"use client";

/**
 * Foto nel reel: ogni foto diventa una breve clip video ferma, codificata nel browser. Il movimento lento
 * (zoom, scorrimento) è un'animazione del tratto nel reel: si sceglie e si cambia nell'Editor.
 * Il file caricato è un video come gli altri: niente da cambiare su Supabase.
 */

import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
} from "mediabunny";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];
export const isPhoto = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(f.name);

/** Durata della clip ricavata da una foto: abbastanza per due usi brevi o uno lungo. */
export const PHOTO_SECONDS = 6;
/** Immagine ferma: bastano pochi fotogrammi al secondo. */
const FPS = 15;
const LONG_SIDE = 1920;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Alcuni browser decodificano solo da un <img> (per esempio HEIC su Safari).
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      throw new Error("questo formato di foto non si apre nel browser. Salvala in JPG o PNG e riprova.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Converte una foto in una clip video ferma. Restituisce un file MP4 (o WebM). */
export async function photoToVideo(
  file: File,
  onProgress?: (p: number) => void,
  opts: { seconds?: number } = {},
): Promise<File> {
  const bitmap = await decode(file);
  try {
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = even(bitmap.width * scale);
    const height = even(bitmap.height * scale);
    const codec = await getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width, height });
    if (!codec) throw new Error("questo browser non riesce a creare il video dalla foto. Prova con Chrome o Safari.");
    const mp4 = codec === "avc";
    const output = new Output({
      format: mp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(),
      target: new BufferTarget(),
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    const source = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(source, { frameRate: FPS });
    await output.start();

    ctx.drawImage(bitmap, 0, 0, width, height);
    const frames = Math.round((opts.seconds ?? PHOTO_SECONDS) * FPS);
    for (let n = 0; n < frames; n++) {
      await source.add(n / FPS, 1 / FPS);
      if (n % 10 === 0) onProgress?.(n / frames);
    }
    source.close();
    await output.finalize();
    onProgress?.(1);
    const base = file.name.replace(/\.[^.]+$/, "");
    return new File([output.target.buffer!], `${base}.${mp4 ? "mp4" : "webm"}`, {
      type: mp4 ? "video/mp4" : "video/webm",
    });
  } finally {
    bitmap.close();
  }
}

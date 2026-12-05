"use client";

/**
 * Foto nel reel: ogni foto diventa una breve clip video con un movimento lento (effetto Ken Burns),
 * codificata nel browser. Il file caricato è un video come gli altri: niente da cambiare su Supabase,
 * e Generatore, Editor ed esportazione la trattano come una clip.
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
const FPS = 30;
const LONG_SIDE = 1920;

export type PhotoMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "pan-up" | "pan-down";

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const ease = (t: number) => t * t * (3 - 2 * t);

/** Movimento scelto in base alla forma della foto e al nome, per avere varietà tra foto diverse. */
export function pickMotion(width: number, height: number, name: string): PhotoMotion {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ratio = width / height;
  // Foto molto larghe: si scorre in orizzontale; molto alte: in verticale; le altre: zoom.
  const options: PhotoMotion[] =
    ratio > 1.9
      ? ["pan-left", "pan-right"]
      : ratio < 0.7
        ? ["pan-up", "pan-down", "zoom-in"]
        : ["zoom-in", "zoom-out", "pan-left", "pan-right"];
  return options[h % options.length];
}

/** Riquadro della foto (in frazioni) mostrato all'istante `p` (0-1) del movimento. */
export function motionWindow(motion: PhotoMotion, p: number) {
  const e = ease(p);
  // Zoom contenuto (fino al 14%) e spostamento lungo il margine lasciato dallo zoom: un movimento calmo.
  const Z = 0.14;
  switch (motion) {
    case "zoom-in":
      return { scale: 1 + Z * e, x: 0.5, y: 0.47 };
    case "zoom-out":
      return { scale: 1 + Z * (1 - e), x: 0.5, y: 0.5 };
    case "pan-left":
      return { scale: 1 + Z * 0.8, x: 0.62 - 0.24 * e, y: 0.5 };
    case "pan-right":
      return { scale: 1 + Z * 0.8, x: 0.38 + 0.24 * e, y: 0.5 };
    case "pan-up":
      return { scale: 1 + Z * 0.8, x: 0.5, y: 0.62 - 0.24 * e };
    case "pan-down":
      return { scale: 1 + Z * 0.8, x: 0.5, y: 0.38 + 0.24 * e };
  }
}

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

/** Converte una foto in una clip video con movimento lento. Restituisce un file MP4 (o WebM). */
export async function photoToVideo(
  file: File,
  onProgress?: (p: number) => void,
  opts: { seconds?: number; motion?: PhotoMotion } = {},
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

    const motion = opts.motion ?? pickMotion(bitmap.width, bitmap.height, file.name);
    const frames = Math.round((opts.seconds ?? PHOTO_SECONDS) * FPS);
    for (let n = 0; n < frames; n++) {
      const w = motionWindow(motion, frames > 1 ? n / (frames - 1) : 0);
      // Porzione della foto visibile: 1/scale del lato, centrata su (x, y) senza uscire dai bordi.
      const sw = bitmap.width / w.scale;
      const sh = bitmap.height / w.scale;
      const sx = Math.min(bitmap.width - sw, Math.max(0, w.x * bitmap.width - sw / 2));
      const sy = Math.min(bitmap.height - sh, Math.max(0, w.y * bitmap.height - sh / 2));
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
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

"use client";

/**
 * Esportazione del reel in un unico file video, tutta nel browser (WebCodecs + Mediabunny).
 * Ogni clip viene ritagliata al formato scelto ("cover"), ricodificata a 30 fps e unita alle altre;
 * l'audio viene ricampionato a 48 kHz stereo e, per le clip senza audio, sostituito da silenzio.
 */

import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  UrlSource,
  WebMOutputFormat,
} from "mediabunny";
import { overlaps, transitionFrame, type Transition } from "./transitions";
import { drawTitles, type Titles } from "./titles";

export type AspectId = "16:9" | "9:16" | "1:1" | "2.39:1";
export type Quality = "720p" | "1080p" | "4K";

const RATIOS: Record<AspectId, number> = {
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "1:1": 1,
  "2.39:1": 2.39,
};
const SHORT_SIDE: Record<Quality, number> = {
  "720p": 720,
  "1080p": 1080,
  "4K": 2160,
};
/** Oltre questo lato lungo molti encoder H.264 si rifiutano di lavorare. */
const MAX_LONG_SIDE = 4096;
const FPS = 30;
const SAMPLE_RATE = 48000;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Dimensioni in pixel del file finale. */
export function outputSize(aspect: AspectId, quality: Quality) {
  const ratio = RATIOS[aspect];
  const short = SHORT_SIDE[quality];
  let w = ratio >= 1 ? short * ratio : short;
  let h = ratio >= 1 ? short : short / ratio;
  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(w, h));
  w *= scale;
  h *= scale;
  return { width: even(w), height: even(h) };
}

export type ExportProgress = {
  phase: "preparazione" | "rendering" | "finalizzazione";
  ratio: number;
  clip: number;
};

export type ExportResult = {
  blob: Blob;
  /** Durata in secondi. */
  duration: number;
  extension: string;
  codec: string;
  width: number;
  height: number;
};

export async function renderReel(opts: {
  urls: string[];
  /** Transizione in uscita di ogni clip, nello stesso ordine di `urls`. */
  transitions?: Transition[];
  /** Titoli di apertura e chiusura. */
  titles?: Titles;
  /** Traccia musicale (URL leggibile dal browser) e suo volume 0-1. */
  music?: { url: string; volume: number } | null;
  aspect: AspectId;
  quality: Quality;
  onProgress?: (p: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const { urls, onProgress, signal } = opts;
  if (urls.length === 0) throw new Error("Il reel è vuoto");
  const { width, height } = outputSize(opts.aspect, opts.quality);
  onProgress?.({ phase: "preparazione", ratio: 0, clip: 0 });

  const inputs = urls.map((url) => new Input({ source: new UrlSource(url), formats: ALL_FORMATS }));
  let output: Output | null = null;
  try {
    const clips = await Promise.all(
      inputs.map(async (input) => {
        const video = await input.getPrimaryVideoTrack();
        if (!video) throw new Error("Una clip non contiene video");
        const audio = await input.getPrimaryAudioTrack();
        const start = await video.getFirstTimestamp();
        const duration = (await video.computeDuration()) - start;
        return {
          video,
          audio,
          start,
          frames: Math.max(1, Math.round(duration * FPS)),
        };
      }),
    );
    // Le transizioni sovrappongono la fine di una clip all'inizio della successiva.
    const kinds = clips.map((_, i) => opts.transitions?.[i] ?? "taglio");
    const overlapFrames = overlaps(
      clips.map((c) => c.frames / FPS),
      kinds,
    ).map((o) => Math.floor(o * FPS));
    const offsets: number[] = [];
    let cursor = 0;
    clips.forEach((c, i) => {
      offsets.push(cursor);
      cursor += c.frames - overlapFrames[i];
    });
    const totalFrames = cursor;

    // H.264 in MP4 dove possibile (massima compatibilità), altrimenti VP9 in WebM.
    const videoCodec = await getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width, height });
    if (!videoCodec) throw new Error(`Questo browser non riesce a codificare video ${width}×${height}`);
    const format = videoCodec === "avc" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat();
    // La musica si scarica subito: senza, inutile preparare la traccia audio.
    let musicData: ArrayBuffer | null = null;
    if (opts.music?.url) {
      const res = await fetch(opts.music.url);
      if (!res.ok) throw new Error("Traccia musicale non disponibile");
      musicData = await res.arrayBuffer();
    }
    const withAudio = clips.some((c) => c.audio) || !!musicData;
    const audioCodec = withAudio
      ? await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs(), {
          numberOfChannels: 2,
          sampleRate: SAMPLE_RATE,
        })
      : null;

    output = new Output({ format, target: new BufferTarget() });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const videoSource = new CanvasSource(canvas, {
      codec: videoCodec,
      bitrate: QUALITY_HIGH,
      keyFrameInterval: 2,
    });
    output.addVideoTrack(videoSource, { frameRate: FPS });
    const audioSource = audioCodec ? new AudioBufferSource({ codec: audioCodec, bitrate: QUALITY_HIGH }) : null;
    if (audioSource) output.addAudioTrack(audioSource);
    await output.start();

    const abortIfNeeded = () => {
      if (signal?.aborted) throw new DOMException("Esportazione annullata", "AbortError");
    };

    // Audio: un unico mix dell'intero reel, con dissolvenza incrociata dove le clip si sovrappongono.
    if (audioSource) {
      const mix = new OfflineAudioContext(2, Math.round((totalFrames / FPS) * SAMPLE_RATE), SAMPLE_RATE);
      for (const [k, clip] of clips.entries()) {
        if (!clip.audio) continue;
        abortIfNeeded();
        const at = offsets[k] / FPS;
        const seconds = clip.frames / FPS;
        const gain = mix.createGain();
        gain.connect(mix.destination);
        const fadeIn = k > 0 ? overlapFrames[k - 1] / FPS : 0;
        const fadeOut = overlapFrames[k] / FPS;
        gain.gain.setValueAtTime(fadeIn ? 0 : 1, at);
        if (fadeIn) gain.gain.linearRampToValueAtTime(1, at + fadeIn);
        if (fadeOut) {
          gain.gain.setValueAtTime(1, at + seconds - fadeOut);
          gain.gain.linearRampToValueAtTime(0, at + seconds);
        }
        for await (const { buffer, timestamp } of new AudioBufferSink(clip.audio).buffers(
          clip.start,
          clip.start + seconds,
        )) {
          const node = mix.createBufferSource();
          node.buffer = buffer;
          node.connect(gain);
          const rel = timestamp - clip.start;
          if (rel >= 0) node.start(at + rel);
          else node.start(at, -rel);
          node.stop(at + seconds);
        }
      }
      if (musicData && opts.music) {
        const end = totalFrames / FPS;
        const track = mix.createBufferSource();
        track.buffer = await mix.decodeAudioData(musicData);
        const gain = mix.createGain();
        gain.gain.setValueAtTime(opts.music.volume, 0);
        gain.gain.setValueAtTime(opts.music.volume, Math.max(0, end - 2));
        gain.gain.linearRampToValueAtTime(0, end);
        track.connect(gain).connect(mix.destination);
        track.start(0);
      }
      await audioSource.add(await mix.startRendering());
    }

    // Video: fotogramma per fotogramma; durante una transizione si disegnano due clip insieme.
    type Reader = {
      it: AsyncIterator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null>;
      last: CanvasImageSource | null;
    };
    const readers = new Map<number, Reader>();
    const nextFrame = async (k: number) => {
      let r = readers.get(k);
      if (!r) {
        const clip = clips[k];
        const sink = new CanvasSink(clip.video, {
          width,
          height,
          fit: "cover",
          poolSize: 3,
        });
        const times = Array.from({ length: clip.frames }, (_, i) => clip.start + i / FPS);
        r = {
          it: sink.canvasesAtTimestamps(times)[Symbol.asyncIterator](),
          last: null,
        };
        readers.set(k, r);
      }
      const { value, done } = await r.it.next();
      // Se il decoder restituisce meno fotogrammi del previsto, si ripete l'ultimo per non perdere la sincronia.
      if (!done && value) r.last = value.canvas;
      return r.last;
    };
    const draw = (img: CanvasImageSource | null, x = 0, alpha = 1, blur = 0) => {
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (blur) ctx.filter = `blur(${blur}px)`;
      ctx.drawImage(img, x * width, 0, width, height);
      ctx.restore();
    };

    for (let n = 0; n < totalFrames; n++) {
      abortIfNeeded();
      const active = clips.map((_, k) => k).filter((k) => n >= offsets[k] && n < offsets[k] + clips[k].frames);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      if (active.length === 1) {
        draw(await nextFrame(active[0]));
      } else if (active.length >= 2) {
        const [a, b] = active;
        const p = (n - offsets[b] + 0.5) / overlapFrames[a];
        const f = transitionFrame(kinds[a], p);
        const blur = f.blur * width;
        const imgA = await nextFrame(a);
        const imgB = await nextFrame(b);
        draw(imgA, f.outX, 1, blur);
        draw(imgB, f.inX, f.inOpacity, blur);
      }
      // Le clip finite liberano il decoder.
      for (const [k, r] of readers) {
        if (n >= offsets[k] + clips[k].frames - 1) {
          void r.it.return?.(undefined);
          readers.delete(k);
        }
      }
      if (opts.titles) drawTitles(ctx, width, height, n / FPS, totalFrames / FPS, opts.titles);
      await videoSource.add(n / FPS, 1 / FPS);
      if (n % 5 === 0)
        onProgress?.({
          phase: "rendering",
          ratio: n / totalFrames,
          clip: active[active.length - 1] ?? 0,
        });
    }

    onProgress?.({ phase: "finalizzazione", ratio: 1, clip: clips.length - 1 });
    await output.finalize();
    const buffer = (output.target as BufferTarget).buffer!;
    return {
      duration: totalFrames / FPS,
      blob: new Blob([buffer], { type: format.mimeType }),
      extension: format.fileExtension,
      codec: videoCodec === "avc" ? "H.264" : videoCodec.toUpperCase(),
      width,
      height,
    };
  } catch (e) {
    if (output && output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => {});
    throw e;
  } finally {
    inputs.forEach((i) => i.dispose());
  }
}

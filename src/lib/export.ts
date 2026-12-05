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
import {
  clipFrame,
  fxOverlays,
  IDENTITY,
  merge,
  rand,
  type Anim,
  type Frame,
  type FxId,
  type Overlay,
} from "./effects";
import { drawTitles, type Titles } from "./titles";
import { drawTextLayers, type TextLayer } from "./text-layers";
import { drawShapeLayers, type ShapeLayer } from "./shapes";
import { drawOverlay, overlayFrame, overlayHeight, type OverlayLayer } from "./overlays";
import { DUCK_LEVEL, DUCK_RAMP, duckIntervals, type AudioLayer } from "./audio-layers";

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

/** Un segmento da esportare: file sorgente, attacco e stacco (secondi), velocità, volume 0-1, filtro CSS e animazioni. */
export type ExportClip = {
  url: string;
  in: number;
  out: number;
  speed: number;
  volume: number;
  filter: string;
  anim?: Anim;
  fx?: FxId;
};

export async function renderReel(opts: {
  clips: ExportClip[];
  /** Transizione in uscita di ogni segmento, nello stesso ordine di `clips`. */
  transitions?: Transition[];
  /** Titoli di apertura e chiusura. */
  titles?: Titles;
  /** Livelli di testo sopra il video. */
  texts?: TextLayer[];
  /** Sticker e forme. */
  shapes?: ShapeLayer[];
  /** Overlay video, ciascuno con l'URL leggibile della sua clip. */
  overlays?: { layer: OverlayLayer; url: string }[];
  /** Voce fuori campo ed effetti sonori, ciascuno con l'URL leggibile del suo file. */
  audios?: { layer: AudioLayer; url: string }[];
  /** Traccia musicale (URL leggibile dal browser) e suo volume 0-1. */
  music?: { url: string; volume: number } | null;
  aspect: AspectId;
  quality: Quality;
  onProgress?: (p: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const { onProgress, signal } = opts;
  const segs = opts.clips;
  if (segs.length === 0) throw new Error("Il reel è vuoto");
  const { width, height } = outputSize(opts.aspect, opts.quality);
  onProgress?.({ phase: "preparazione", ratio: 0, clip: 0 });

  // Un solo Input per file, anche se la stessa clip compare in più segmenti.
  const byUrl = new Map<string, Input>();
  for (const { url } of [...segs, ...(opts.overlays ?? [])])
    if (!byUrl.has(url)) byUrl.set(url, new Input({ source: new UrlSource(url), formats: ALL_FORMATS }));
  const inputs = [...byUrl.values()];
  let output: Output | null = null;
  try {
    const clips = await Promise.all(
      segs.map(async (seg) => {
        const input = byUrl.get(seg.url)!;
        const video = await input.getPrimaryVideoTrack();
        if (!video) throw new Error("Una clip non contiene video");
        const audio = await input.getPrimaryAudioTrack();
        const first = await video.getFirstTimestamp();
        const duration = (await video.computeDuration()) - first;
        // Attacco e stacco nella sorgente, entro la durata reale del file.
        const from = Math.min(Math.max(0, seg.in), Math.max(0, duration - 1 / FPS));
        const to = Math.min(duration, Math.max(from + 1 / FPS, seg.out));
        return {
          video,
          audio,
          /** Istante del file da cui parte il segmento. */
          start: first + from,
          /** Durata nella sorgente. */
          source: to - from,
          speed: seg.speed,
          volume: seg.volume,
          filter: seg.filter,
          anim: seg.anim,
          fx: seg.fx,
          frames: Math.max(1, Math.round(((to - from) / seg.speed) * FPS)),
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
    // Voce ed effetti: si scaricano subito, come la musica.
    const extra = await Promise.all(
      (opts.audios ?? []).map(async ({ layer, url }) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Audio «${layer.name}» non disponibile`);
        return { layer, data: await res.arrayBuffer() };
      }),
    );
    const withAudio = clips.some((c) => c.audio && c.volume > 0) || !!musicData || extra.length > 0;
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
      // Audio delle clip e musica passano da qui: mentre parla la voce fuori campo si abbassano.
      const bed = mix.createGain();
      bed.connect(mix.destination);
      bed.gain.setValueAtTime(1, 0);
      for (const [a, b] of duckIntervals((opts.audios ?? []).map((x) => x.layer))) {
        bed.gain.setValueAtTime(1, Math.max(0, a - DUCK_RAMP));
        bed.gain.linearRampToValueAtTime(DUCK_LEVEL, Math.max(0, a));
        bed.gain.setValueAtTime(DUCK_LEVEL, b);
        bed.gain.linearRampToValueAtTime(1, b + DUCK_RAMP);
      }
      for (const [k, clip] of clips.entries()) {
        if (!clip.audio || clip.volume <= 0) continue;
        abortIfNeeded();
        const at = offsets[k] / FPS;
        const seconds = clip.frames / FPS;
        const gain = mix.createGain();
        gain.connect(bed);
        const fadeIn = k > 0 ? overlapFrames[k - 1] / FPS : 0;
        const fadeOut = overlapFrames[k] / FPS;
        const vol = clip.volume;
        gain.gain.setValueAtTime(fadeIn ? 0 : vol, at);
        if (fadeIn) gain.gain.linearRampToValueAtTime(vol, at + fadeIn);
        if (fadeOut) {
          gain.gain.setValueAtTime(vol, at + seconds - fadeOut);
          gain.gain.linearRampToValueAtTime(0, at + seconds);
        }
        for await (const { buffer, timestamp } of new AudioBufferSink(clip.audio).buffers(
          clip.start,
          clip.start + clip.source,
        )) {
          const node = mix.createBufferSource();
          node.buffer = buffer;
          // Con la velocità cambiata l'audio accelera o rallenta insieme al video.
          node.playbackRate.value = clip.speed;
          node.connect(gain);
          const rel = (timestamp - clip.start) / clip.speed;
          if (rel >= 0) node.start(at + rel);
          else node.start(at, -rel * clip.speed);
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
        track.connect(gain).connect(bed);
        track.start(0);
      }
      for (const { layer, data } of extra) {
        abortIfNeeded();
        const node = mix.createBufferSource();
        node.buffer = await mix.decodeAudioData(data);
        const gain = mix.createGain();
        const a = layer.start;
        const b = layer.start + layer.dur;
        gain.gain.setValueAtTime(layer.fadeIn > 0 ? 0 : layer.volume, a);
        if (layer.fadeIn > 0) gain.gain.linearRampToValueAtTime(layer.volume, a + layer.fadeIn);
        if (layer.fadeOut > 0) {
          gain.gain.setValueAtTime(layer.volume, Math.max(a, b - layer.fadeOut));
          gain.gain.linearRampToValueAtTime(0, b);
        }
        node.connect(gain).connect(mix.destination);
        node.start(a, layer.from, layer.dur);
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
        const times = Array.from({ length: clip.frames }, (_, i) => clip.start + (i * clip.speed) / FPS);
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
    /** Animazione della clip `k` al fotogramma `n` del reel. */
    const frameOf = (k: number, n: number): Frame => clipFrame(clips[k], (n - offsets[k]) / FPS, clips[k].frames / FPS);
    // Grana: una tessera di rumore generata una volta, disegnata con uno spostamento diverso a ogni fotogramma.
    let grain: HTMLCanvasElement | null = null;
    const grainTile = () => {
      if (grain) return grain;
      grain = document.createElement("canvas");
      grain.width = grain.height = 160;
      const g = grain.getContext("2d")!;
      const img = g.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return grain;
    };
    /** Veli degli effetti continui, come in src/components/fx-overlay.tsx. */
    const drawOverlays = (overlays: Overlay[], n: number, alpha: number) => {
      const t = n / FPS;
      for (const o of overlays) {
        ctx.save();
        ctx.globalAlpha = alpha;
        if (o === "luce") {
          const pos = 0.5 - 0.5 * Math.cos((Math.PI * t) / 6);
          const g = ctx.createLinearGradient(width * (pos * 2 - 1.5), 0, width * (pos * 2 + 0.5), height * 0.6);
          g.addColorStop(0.25, "rgba(255,140,60,0)");
          g.addColorStop(0.5, "rgba(255,140,60,0.55)");
          g.addColorStop(0.75, "rgba(255,80,120,0)");
          ctx.globalCompositeOperation = "screen";
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        } else if (o === "righe") {
          ctx.fillStyle = "rgba(0,0,0,0.2)";
          const step = Math.max(3, Math.round(height / 360));
          for (let y = 0; y < height; y += step) ctx.fillRect(0, y, width, Math.max(1, step / 3));
        } else if (o === "grana") {
          ctx.globalCompositeOperation = "overlay";
          ctx.globalAlpha = alpha * 0.25;
          const pattern = ctx.createPattern(grainTile(), "repeat");
          if (pattern) {
            const step = Math.floor(t * 12);
            ctx.translate(rand(step) * 160, rand(step + 3) * 160);
            ctx.fillStyle = pattern;
            ctx.fillRect(-160, -160, width + 320, height + 320);
          }
        } else if (o === "vignetta") {
          const r = Math.hypot(width, height) / 2;
          const g = ctx.createRadialGradient(width / 2, height / 2, r * 0.55, width / 2, height / 2, r);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(1, "rgba(0,0,0,0.6)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
      }
    };
    const draw = (img: CanvasImageSource | null, color: string, x = 0, alpha = 1, blur = 0, f: Frame = IDENTITY) => {
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = alpha * f.opacity;
      const totalBlur = Math.max(blur, f.blur * width);
      const filter = [color, totalBlur ? `blur(${totalBlur}px)` : "", f.hue ? `hue-rotate(${f.hue}deg)` : ""]
        .filter(Boolean)
        .join(" ");
      if (filter) ctx.filter = filter;
      // Come nell'anteprima: spostamento, poi scala e rotazione attorno al centro.
      ctx.translate(width / 2 + (x + f.x) * width, height / 2 + f.y * height);
      ctx.scale(f.scale, f.scale);
      ctx.rotate((f.rotate * Math.PI) / 180);
      ctx.drawImage(img, -width / 2, -height / 2, width, height);
      ctx.restore();
      if (f.flash > 0) {
        ctx.save();
        ctx.globalAlpha = f.flash * alpha;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    };

    // Overlay: un lettore per overlay, con i fotogrammi già ritagliati alle sue proporzioni.
    const overlayItems = await Promise.all(
      (opts.overlays ?? []).map(async ({ layer, url }) => {
        const video = await byUrl.get(url)!.getPrimaryVideoTrack();
        const first = video ? await video.getFirstTimestamp() : 0;
        const from = Math.ceil(layer.start * FPS);
        const to = Math.min(totalFrames - 1, Math.floor((layer.start + layer.dur) * FPS));
        return {
          layer,
          video,
          first,
          from,
          to,
          it: null as Reader["it"] | null,
          last: null as CanvasImageSource | null,
        };
      }),
    );
    const overlayImage = async (o: (typeof overlayItems)[number]) => {
      if (!o.video) return null;
      if (!o.it) {
        const w = Math.max(2, Math.round(o.layer.size * width));
        const h = Math.max(2, Math.round(overlayHeight(o.layer, width / height) * height));
        const sink = new CanvasSink(o.video, { width: w, height: h, fit: "cover", poolSize: 2 });
        const times = Array.from(
          { length: Math.max(1, o.to - o.from + 1) },
          (_, i) => o.first + o.layer.from + Math.max(0, (o.from + i) / FPS - o.layer.start),
        );
        o.it = sink.canvasesAtTimestamps(times)[Symbol.asyncIterator]();
      }
      const { value, done } = await o.it.next();
      if (!done && value) o.last = value.canvas;
      return o.last;
    };

    for (let n = 0; n < totalFrames; n++) {
      abortIfNeeded();
      const active = clips.map((_, k) => k).filter((k) => n >= offsets[k] && n < offsets[k] + clips[k].frames);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      if (active.length === 1) {
        const k = active[0];
        draw(await nextFrame(k), clips[k].filter, 0, 1, 0, frameOf(k, n));
        drawOverlays(fxOverlays(clips[k].fx), n, 1);
      } else if (active.length >= 2) {
        const [a, b] = active;
        const p = (n - offsets[b] + 0.5) / overlapFrames[a];
        const f = transitionFrame(kinds[a], p);
        const blur = f.blur * width;
        const imgA = await nextFrame(a);
        const imgB = await nextFrame(b);
        const fa = merge(frameOf(a, n), { scale: f.outScale, rotate: f.outRotate, opacity: f.outOpacity, hue: f.hue });
        const fb = merge(frameOf(b, n), { scale: f.inScale, rotate: f.inRotate, hue: f.hue });
        draw(imgA, clips[a].filter, f.outX, 1, blur, fa);
        drawOverlays(fxOverlays(clips[a].fx), n, f.outOpacity);
        draw(imgB, clips[b].filter, f.inX, f.inOpacity, blur, fb);
        drawOverlays(fxOverlays(clips[b].fx), n, f.inOpacity);
        for (const [veil, color] of [
          [f.flash, "#fff"],
          [f.black, "#000"],
        ] as const) {
          if (veil <= 0) continue;
          ctx.save();
          ctx.globalAlpha = veil;
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
        }
      }
      // Le clip finite liberano il decoder.
      for (const [k, r] of readers) {
        if (n >= offsets[k] + clips[k].frames - 1) {
          void r.it.return?.(undefined);
          readers.delete(k);
        }
      }
      for (const o of overlayItems) {
        if (n < o.from || n > o.to) continue;
        const img = await overlayImage(o);
        const f = overlayFrame(o.layer, n / FPS);
        if (img && f) drawOverlay(ctx, width, height, o.layer, f, img);
        if (n === o.to) void o.it?.return?.(undefined);
      }
      if (opts.shapes?.length) drawShapeLayers(ctx, width, height, n / FPS, opts.shapes);
      if (opts.texts?.length) drawTextLayers(ctx, width, height, n / FPS, opts.texts);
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

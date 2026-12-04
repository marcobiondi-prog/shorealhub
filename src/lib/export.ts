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
  extension: string;
  codec: string;
  width: number;
  height: number;
};

export async function renderReel(opts: {
  urls: string[];
  aspect: AspectId;
  quality: Quality;
  onProgress?: (p: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const { urls, onProgress, signal } = opts;
  if (urls.length === 0) throw new Error("Il reel è vuoto");
  const { width, height } = outputSize(opts.aspect, opts.quality);
  onProgress?.({ phase: "preparazione", ratio: 0, clip: 0 });

  const inputs = urls.map(
    (url) => new Input({ source: new UrlSource(url), formats: ALL_FORMATS }),
  );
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
    const totalFrames = clips.reduce((t, c) => t + c.frames, 0);

    // H.264 in MP4 dove possibile (massima compatibilità), altrimenti VP9 in WebM.
    const videoCodec = await getFirstEncodableVideoCodec(
      ["avc", "vp9", "av1"],
      { width, height },
    );
    if (!videoCodec)
      throw new Error(
        `Questo browser non riesce a codificare video ${width}×${height}`,
      );
    const format =
      videoCodec === "avc"
        ? new Mp4OutputFormat({ fastStart: "in-memory" })
        : new WebMOutputFormat();
    const withAudio = clips.some((c) => c.audio);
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
    const audioSource = audioCodec
      ? new AudioBufferSource({ codec: audioCodec, bitrate: QUALITY_HIGH })
      : null;
    if (audioSource) output.addAudioTrack(audioSource);
    await output.start();

    let done = 0;
    for (const [k, clip] of clips.entries()) {
      const seconds = clip.frames / FPS;

      // L'audio della clip va prima del video, così il muxer può scrivere i dati man mano.
      if (audioSource) {
        const length = Math.round(seconds * SAMPLE_RATE);
        const mix = new OfflineAudioContext(2, length, SAMPLE_RATE);
        if (clip.audio) {
          for await (const { buffer, timestamp } of new AudioBufferSink(
            clip.audio,
          ).buffers(clip.start, clip.start + seconds)) {
            const node = mix.createBufferSource();
            node.buffer = buffer;
            node.connect(mix.destination);
            const at = timestamp - clip.start;
            if (at >= 0) node.start(at);
            else node.start(0, -at);
          }
        }
        await audioSource.add(await mix.startRendering());
      }

      const sink = new CanvasSink(clip.video, {
        width,
        height,
        fit: "cover",
        poolSize: 2,
      });
      const times = Array.from(
        { length: clip.frames },
        (_, i) => clip.start + i / FPS,
      );
      let i = 0;
      for await (const frame of sink.canvasesAtTimestamps(times)) {
        if (signal?.aborted)
          throw new DOMException("Esportazione annullata", "AbortError");
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
        if (frame) ctx.drawImage(frame.canvas, 0, 0, width, height);
        await videoSource.add((done + i) / FPS, 1 / FPS);
        i++;
        if (i % 5 === 0)
          onProgress?.({
            phase: "rendering",
            ratio: (done + i) / totalFrames,
            clip: k,
          });
      }
      // Se il decoder restituisce meno fotogrammi del previsto, si ripete l'ultimo per non perdere la sincronia.
      for (; i < clip.frames; i++)
        await videoSource.add((done + i) / FPS, 1 / FPS);
      done += clip.frames;
    }

    onProgress?.({ phase: "finalizzazione", ratio: 1, clip: clips.length - 1 });
    await output.finalize();
    const buffer = (output.target as BufferTarget).buffer!;
    return {
      blob: new Blob([buffer], { type: format.mimeType }),
      extension: format.fileExtension,
      codec: videoCodec === "avc" ? "H.264" : videoCodec.toUpperCase(),
      width,
      height,
    };
  } catch (e) {
    if (output && output.state !== "finalized" && output.state !== "canceled")
      await output.cancel().catch(() => {});
    throw e;
  } finally {
    inputs.forEach((i) => i.dispose());
  }
}

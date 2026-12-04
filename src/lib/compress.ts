import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } from "mediabunny";

/** Limite per file dello spazio Supabase gratuito. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** Obiettivo della compressione, con un margine sotto il limite. */
const TARGET_BYTES = 44 * 1024 * 1024;
const AUDIO_BITRATE = 96_000;
const MAX_VIDEO_BITRATE = 6_000_000;
const MIN_VIDEO_BITRATE = 600_000;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Comprime nel browser un video troppo grande per lo spazio gratuito: H.264 in MP4,
 * con il bitrate calcolato sulla durata in modo che il file resti sotto i 50 MB.
 */
export async function compressVideo(file: File, onProgress?: (p: number) => void): Promise<File> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error("Il file non contiene video.");
  const duration = await input.computeDuration();
  const budget = (TARGET_BYTES * 8) / Math.max(duration, 1) - AUDIO_BITRATE;
  if (budget < MIN_VIDEO_BITRATE) {
    const minutes = Math.floor((TARGET_BYTES * 8) / (MIN_VIDEO_BITRATE + AUDIO_BITRATE) / 60);
    throw new Error(
      `la clip dura troppo per lo spazio gratuito (massimo circa ${minutes} minuti per clip). Accorciala e riprova.`,
    );
  }
  const w = track.displayWidth;
  const h = track.displayHeight;

  const encode = async (bitrate: number, longSide: number, onStep?: (p: number) => void) => {
    const scale = Math.min(1, longSide / Math.max(w, h));
    const size = w >= h ? { width: even(w * scale) } : { height: even(h * scale) };
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        ...size,
        codec: "avc",
        // Bitrate costante: con quello variabile i video molto "rumorosi" superano di molto l'obiettivo.
        bitrate: new Quality({ bitrate: Math.round(bitrate), bitrateMode: "constant" }),
        forceTranscode: true,
      },
      audio: { bitrate: AUDIO_BITRATE },
    });
    if (!conversion.isValid)
      throw new Error("questo browser non riesce a comprimere il video. Prova con Chrome o Edge.");
    if (onStep) conversion.onProgress = onStep;
    await conversion.execute();
    return output.target.buffer;
  };

  let bitrate = Math.min(MAX_VIDEO_BITRATE, budget);
  // Con meno bitrate conviene una risoluzione più bassa: 1080p da 3 Mbit/s, altrimenti 720p.
  let longSide = bitrate >= 3_000_000 ? 1920 : 1280;
  let buffer = await encode(bitrate, longSide, (p) => onProgress?.(p * 0.5));
  // Su immagini molto "rumorose" l'encoder del browser non scende sotto una certa qualità e sfora il bitrate:
  // un secondo passaggio riduce bitrate e risoluzione in proporzione (il peso cresce con i pixel).
  if (buffer && buffer.byteLength > MAX_UPLOAD_BYTES) {
    const ratio = (TARGET_BYTES / buffer.byteLength) * 0.85;
    bitrate = Math.max(MIN_VIDEO_BITRATE / 2, bitrate * ratio);
    longSide = Math.max(480, Math.min(longSide, Math.max(w, h)) * Math.sqrt(ratio));
    buffer = await encode(bitrate, longSide, (p) => onProgress?.(0.5 + p * 0.5));
  }
  onProgress?.(1);
  if (!buffer || buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("anche compressa supera i 50 MB. Accorcia la clip e riprova.");
  }
  return new File([buffer], file.name.replace(/\.[^.]+$/, "") + ".mp4", { type: "video/mp4" });
}

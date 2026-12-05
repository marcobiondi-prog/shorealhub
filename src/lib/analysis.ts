"use client";

import { analyzeCurve, type Curve } from "./moments";

/**
 * Analisi delle clip nel browser, senza servizi esterni.
 * Si campionano alcuni fotogrammi e si misurano nitidezza, esposizione, contrasto e movimento.
 * La varietà si calcola confrontando i colori con quelli delle altre clip del progetto.
 */

export type Breakdown = { quality: number; motion: number; variety: number };

export type Analysis = {
  duration: number;
  width: number;
  height: number;
  breakdown: Omit<Breakdown, "variety">;
  palette: [string, string];
  tags: string[];
  thumbnail: Blob | null;
  /** Voto dei tratti della clip (lib/moments). */
  curve: Curve | null;
};

/** Pesi del punteggio finale. I volti non sono rilevati, quindi non pesano. */
export const SCORE_WEIGHTS = { quality: 0.5, motion: 0.3, variety: 0.2 } as const;

export const SAMPLE_W = 160;
export const SAMPLE_H = 90;
const SAMPLES = 8;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function loadVideo(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => resolve({ video, url });
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Formato video non leggibile dal browser"));
    };
    video.src = url;
  });
}

export function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = t;
  });
}

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Statistiche di un fotogramma: luminanza, varianza del Laplaciano (nitidezza), colori medi. */
export function frameStats(data: Uint8ClampedArray) {
  const n = SAMPLE_W * SAMPLE_H;
  const gray = new Float32Array(n);
  let sum = 0;
  const top = [0, 0, 0];
  const bottom = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = y;
    sum += y;
    const half = i < n / 2 ? top : bottom;
    half[0] += r;
    half[1] += g;
    half[2] += b;
  }
  const mean = sum / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) varSum += (gray[i] - mean) ** 2;

  let lapSum = 0,
    lapSq = 0,
    count = 0;
  for (let y = 1; y < SAMPLE_H - 1; y++) {
    for (let x = 1; x < SAMPLE_W - 1; x++) {
      const i = y * SAMPLE_W + x;
      const l = gray[i - 1] + gray[i + 1] + gray[i - SAMPLE_W] + gray[i + SAMPLE_W] - 4 * gray[i];
      lapSum += l;
      lapSq += l * l;
      count++;
    }
  }
  const lapMean = lapSum / count;
  return {
    gray,
    mean: mean / 255,
    std: Math.sqrt(varSum / n) / 255,
    sharpness: lapSq / count - lapMean * lapMean,
    top: top.map((v) => v / (n / 2)),
    bottom: bottom.map((v) => v / (n / 2)),
  };
}

export async function analyzeVideo(file: File, onProgress?: (p: number) => void): Promise<Analysis> {
  const { video, url } = await loadVideo(file);
  try {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const { videoWidth: width, videoHeight: height } = video;

    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    const stats: ReturnType<typeof frameStats>[] = [];
    let thumbnail: Blob | null = null;
    for (let k = 0; k < SAMPLES; k++) {
      const t = duration > 0 ? ((k + 0.5) / SAMPLES) * duration : 0;
      await seek(video, Math.min(t, Math.max(0, duration - 0.05)));
      ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
      stats.push(frameStats(ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data));
      if (k === Math.floor(SAMPLES / 3)) thumbnail = await captureThumbnail(video, width, height);
      onProgress?.((k + 1) / SAMPLES);
    }

    const avg = (f: (s: (typeof stats)[number]) => number) => stats.reduce((a, s) => a + f(s), 0) / stats.length;

    // Nitidezza: varianza del Laplaciano su scala logaritmica (circa 10 = sfocato, 600+ = nitido).
    const sharp = clamp01((Math.log10(avg((s) => s.sharpness) + 1) - 1) / 1.8);
    // Esposizione: migliore vicino a metà scala; contrasto: deviazione standard della luminanza.
    const mean = avg((s) => s.mean);
    const exposure = clamp01(1 - Math.abs(mean - 0.47) * 2.2);
    const contrast = clamp01(avg((s) => s.std) / 0.22);
    const resolution = clamp01(Math.min(width, height) / 1080);
    const quality = 0.45 * sharp + 0.25 * exposure + 0.15 * contrast + 0.15 * resolution;

    // Movimento: differenza media tra fotogrammi consecutivi. Troppo caotico penalizza.
    let diff = 0;
    for (let k = 1; k < stats.length; k++) {
      const a = stats[k - 1].gray,
        b = stats[k].gray;
      let d = 0;
      for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
      diff += d / a.length / 255;
    }
    diff /= Math.max(1, stats.length - 1);
    const motion = diff > 0.35 ? clamp01(1 - (diff - 0.35) * 2) : clamp01(diff / 0.12);

    const top = [0, 1, 2].map((c) => avg((s) => s.top[c]));
    const bottom = [0, 1, 2].map((c) => avg((s) => s.bottom[c]));

    const tags: string[] = [];
    tags.push(width > height * 1.1 ? "Orizzontale" : height > width * 1.1 ? "Verticale" : "Quadrato");
    const short = Math.min(width, height);
    tags.push(short >= 2000 ? "4K" : short >= 1000 ? "1080p" : short >= 700 ? "720p" : "SD");
    tags.push(motion >= 0.3 ? "movimento" : "statico");
    if (mean < 0.25) tags.push("scuro");
    else if (mean > 0.7) tags.push("luminoso");

    // Seconda passata, più fitta: il voto di ogni tratto, per scegliere i momenti migliori.
    const curve = await analyzeCurve(video, duration).catch(() => null);

    return {
      curve,
      duration: Math.round(duration * 100) / 100,
      width,
      height,
      breakdown: { quality: Math.round(quality * 100), motion: Math.round(motion * 100) },
      palette: [toHex(top[0], top[1], top[2]), toHex(bottom[0], bottom[1], bottom[2])],
      tags,
      thumbnail,
    };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

function captureThumbnail(video: HTMLVideoElement, w: number, h: number): Promise<Blob | null> {
  const tw = 480;
  const th = Math.round((tw * h) / Math.max(1, w)) || 270;
  const c = document.createElement("canvas");
  c.width = tw;
  c.height = th;
  c.getContext("2d")!.drawImage(video, 0, 0, tw, th);
  return new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.8));
}

/** Varietà: distanza di colore dalla clip più simile già presente (0-100). */
export function varietyScore(palette: string[], others: string[][]): number {
  const valid = others.filter((p) => p.length >= 2);
  if (valid.length === 0 || palette.length < 2) return 70;
  const vec = (p: string[]) => [...hexToRgb(p[0]), ...hexToRgb(p[1])];
  const me = vec(palette);
  const nearest = Math.min(...valid.map((p) => Math.hypot(...vec(p).map((v, i) => v - me[i]))));
  return Math.round(clamp01(nearest / 160) * 100);
}

export function totalScore(b: Breakdown): number {
  return Math.round(
    b.quality * SCORE_WEIGHTS.quality + b.motion * SCORE_WEIGHTS.motion + b.variety * SCORE_WEIGHTS.variety,
  );
}

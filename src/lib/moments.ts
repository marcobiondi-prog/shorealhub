"use client";

/**
 * Momenti migliori dentro una clip. La clip si analizza a finestre brevi: ogni campione riceve un voto
 * (nitidezza, esposizione, contrasto, movimento moderato e stabile). Il Generatore usa la curva per
 * scegliere il tratto più forte della lunghezza che gli serve, invece della parte centrale.
 */

import { frameStats, SAMPLE_H, SAMPLE_W, seek } from "./analysis";

export type Curve = {
  /** Distanza tra due campioni, in secondi. */
  step: number;
  /** Voto 0-100 di ogni campione; il campione `i` sta a `(i + 0.5) * step`. */
  v: number[];
  /** Movimento 0-100 di ogni campione, per mettere le scene dinamiche nei punti forti della musica. */
  m: number[];
};

/** Al massimo tanti campioni per clip: le clip lunghe si campionano più radi. */
const MAX_SAMPLES = 90;
const MIN_STEP = 0.5;
/** Inizio e fine ripresa: spesso mossi o con la camera che parte e si ferma. */
const EDGE = 0.35;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Analizza la curva su un video già caricato (anche remoto, se servito con CORS). */
export async function analyzeCurve(
  video: HTMLVideoElement,
  duration: number,
  onProgress?: (p: number) => void,
): Promise<Curve | null> {
  if (!(duration > 0.6)) return null;
  const step = Math.max(MIN_STEP, duration / MAX_SAMPLES);
  const count = Math.max(1, Math.floor(duration / step));
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const v: number[] = [];
  const m: number[] = [];
  let prev: Float32Array | null = null;
  for (let i = 0; i < count; i++) {
    await seek(video, Math.min(duration - 0.05, (i + 0.5) * step));
    ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    const s = frameStats(ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data);
    const sharp = clamp01((Math.log10(s.sharpness + 1) - 1) / 1.8);
    const exposure = clamp01(1 - Math.abs(s.mean - 0.47) * 2.2);
    const contrast = clamp01(s.std / 0.22);
    let diff = 0;
    if (prev) {
      let d = 0;
      for (let k = 0; k < s.gray.length; k++) d += Math.abs(s.gray[k] - prev[k]);
      diff = d / s.gray.length / 255;
    }
    prev = s.gray;
    // Movimento: vivo ma leggibile. Oltre una certa soglia è un movimento brusco o mosso.
    const motion = i === 0 ? 0.4 : diff > 0.3 ? clamp01(1 - (diff - 0.3) * 2.5) : clamp01(diff / 0.1);
    const score = 0.4 * sharp + 0.2 * exposure + 0.15 * contrast + 0.25 * motion;
    v.push(Math.round(score * 100));
    m.push(Math.round(motion * 100));
    onProgress?.((i + 1) / count);
  }
  return { step: Math.round(step * 1000) / 1000, v, m };
}

/** Scarica (in lettura) un video remoto e ne calcola la curva. */
export async function curveFromUrl(url: string, onProgress?: (p: number) => void): Promise<Curve | null> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("Video non leggibile"));
      video.src = url;
    });
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    return await analyzeCurve(video, duration, onProgress);
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** Curva plausibile per le clip di esempio (senza video), sempre uguale per la stessa clip. */
export function demoCurve(id: string, duration: number): Curve {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
  const step = Math.max(MIN_STEP, duration / MAX_SAMPLES);
  const n = Math.max(1, Math.floor(duration / step));
  const peak = rand() * n;
  const v: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    const near = Math.exp(-(((i - peak) / Math.max(2, n / 4)) ** 2));
    v.push(Math.round(45 + 40 * near + rand() * 12));
    m.push(Math.round(30 + 50 * near * rand() + rand() * 15));
  }
  return { step, v, m };
}

export function parseCurve(raw: unknown): Curve | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const ok = (a: unknown): a is number[] => Array.isArray(a) && a.every((x) => typeof x === "number");
  if (typeof o.curve_step !== "number" || !ok(o.curve)) return null;
  return { step: o.curve_step, v: o.curve, m: ok(o.curve_motion) ? o.curve_motion : o.curve.map(() => 50) };
}

export type Window = { start: number; score: number; motion: number };

/**
 * Tratto migliore di `len` secondi in una clip lunga `duration`, lontano dai tratti già usati (`avoid`).
 * Senza curva si prende la parte centrale.
 */
export function bestWindow(
  curve: Curve | null | undefined,
  duration: number,
  len: number,
  avoid: [number, number][] = [],
): Window {
  const center = { start: Math.max(0, (duration - len) / 2), score: 50, motion: 50 };
  if (len >= duration - 0.05) return { ...center, start: 0 };
  if (!curve || curve.v.length === 0) return center;
  const lo = Math.min(EDGE, (duration - len) / 2);
  const hi = Math.max(lo, duration - len - Math.min(EDGE, (duration - len) / 2));
  const stepT = Math.max(0.1, Math.min(curve.step / 2, 0.25));
  let best: Window | null = null;
  for (let s = lo; s <= hi + 1e-6; s += stepT) {
    const e = s + len;
    if (avoid.some(([a, b]) => s < b - 0.2 && e > a + 0.2)) continue;
    let sum = 0;
    let mot = 0;
    let n = 0;
    for (let i = 0; i < curve.v.length; i++) {
      const t = (i + 0.5) * curve.step;
      if (t < s || t > e) continue;
      sum += curve.v[i];
      mot += curve.m[i] ?? 50;
      n++;
    }
    if (n === 0) {
      // Finestra più corta di un campione: si usa il campione più vicino.
      const i = Math.min(curve.v.length - 1, Math.floor((s + len / 2) / curve.step));
      sum = curve.v[i];
      mot = curve.m[i] ?? 50;
      n = 1;
    }
    const score = sum / n;
    if (!best || score > best.score) best = { start: s, score, motion: mot / n };
  }
  return best ?? center;
}

/** Quante volte una clip può comparire (con tratti diversi) per tratti lunghi `len`. */
export const usesFor = (duration: number, len: number) => Math.max(1, Math.min(3, Math.floor(duration / (len * 2.2))));

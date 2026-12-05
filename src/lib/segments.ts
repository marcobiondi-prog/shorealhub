/**
 * Segmenti del reel: ogni elemento della timeline è un pezzo di una clip, con punti di attacco e stacco,
 * velocità, volume e correzione colore. Condivisi da Editor, Player ed esportazione.
 */

import type { TimelineEntry } from "./supabase/types";
import type { Transition } from "./transitions";
import { fxFilter, lookCss, parseAnim, parseFx, parseLook, type Anim, type FxId, type LookId } from "./effects";
import { isTransition } from "./transitions";

export type ColorAdjust = {
  /** Moltiplicatori: 1 = invariato. */
  brightness: number;
  contrast: number;
  saturation: number;
};

export type Segment = {
  id: string;
  clipId: string;
  /** Attacco e stacco nella clip sorgente, in secondi. */
  in: number;
  out: number;
  /** 1 = velocità normale; 0,25-4. */
  speed: number;
  /** Volume dell'audio della clip, 0-1. */
  volume: number;
  color: ColorAdjust;
  /** Filtro pronto (assente = originale). */
  look?: LookId;
  /** Animazioni di entrata, uscita e continue (assente = nessuna). */
  anim?: Anim;
  /** Effetto continuo (assente = nessuno). */
  fx?: FxId;
};

export const NEUTRAL_COLOR: ColorAdjust = { brightness: 1, contrast: 1, saturation: 1 };
export const MIN_SEGMENT = 0.2;
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

/** Durata del segmento nel reel, tenendo conto della velocità. */
export const segmentSeconds = (s: Segment) => (s.out - s.in) / s.speed;

export const isNeutral = (c: ColorAdjust) => c.brightness === 1 && c.contrast === 1 && c.saturation === 1;

/** Filtro CSS (e di canvas) corrispondente alla correzione colore. */
export const colorFilter = (c: ColorAdjust) =>
  isNeutral(c) ? "" : `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation})`;

/** Filtro CSS completo del segmento: filtro pronto e poi le regolazioni manuali. */
export const segmentFilter = (s: Pick<Segment, "color" | "look" | "fx">) =>
  [lookCss(s.look), fxFilter(s.fx), colorFilter(s.color)].filter(Boolean).join(" ");

export const newSegmentId = (clipId: string) => `${clipId}~${Math.random().toString(36).slice(2, 8)}`;

export function wholeClip(clipId: string, duration: number, id = clipId): Segment {
  return { id, clipId, in: 0, out: duration, speed: 1, volume: 1, color: { ...NEUTRAL_COLOR } };
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const num = (x: unknown, fallback: number) => (typeof x === "number" && Number.isFinite(x) ? x : fallback);

/**
 * Ricostruisce i segmenti da una versione salvata. Le versioni vecchie hanno solo clip intere,
 * identificate dall'id della clip: lo si riusa, così le transizioni salvate restano valide.
 */
export function fromTimeline(timeline: TimelineEntry[], durationOf: (clipId: string) => number | undefined) {
  const seen = new Set<string>();
  const segments: Segment[] = [];
  const transitions: Record<string, Transition> = {};
  for (const e of timeline) {
    const duration = durationOf(e.clip_id);
    if (duration === undefined) continue;
    let id = e.seg_id ?? e.clip_id;
    if (seen.has(id)) id = newSegmentId(e.clip_id);
    seen.add(id);
    const inPoint = clamp(num(e.in, 0), 0, Math.max(0, duration - MIN_SEGMENT));
    const out = clamp(num(e.out, duration) || duration, inPoint + MIN_SEGMENT, duration);
    segments.push({
      id,
      clipId: e.clip_id,
      in: inPoint,
      out,
      speed: clamp(num(e.speed, 1), 0.25, 4),
      volume: clamp(num(e.volume, 1), 0, 1),
      color: {
        brightness: clamp(num(e.color?.brightness, 1), 0, 2),
        contrast: clamp(num(e.color?.contrast, 1), 0, 2),
        saturation: clamp(num(e.color?.saturation, 1), 0, 2),
      },
      look: parseLook(e.look),
      anim: parseAnim(e.anim),
      fx: parseFx(e.fx),
    });
    if (isTransition(e.transition) && e.transition !== "taglio") transitions[id] = e.transition;
  }
  return { segments, transitions };
}

/** I livelli di testo viaggiano sul primo elemento della timeline. */
export function toTimeline(
  segments: Segment[],
  transitions: Record<string, Transition>,
  texts: unknown[] = [],
  overlays: unknown[] = [],
  audios: unknown[] = [],
  shapes: unknown[] = [],
): TimelineEntry[] {
  return segments.map((s, i) => ({
    clip_id: s.clipId,
    seg_id: s.id,
    in: Math.round(s.in * 1000) / 1000,
    out: Math.round(s.out * 1000) / 1000,
    transition: transitions[s.id] ?? "taglio",
    speed: s.speed,
    volume: s.volume,
    ...(isNeutral(s.color) ? {} : { color: s.color }),
    ...(s.look && s.look !== "nessuno" ? { look: s.look } : {}),
    ...(s.anim ? { anim: s.anim } : {}),
    ...(s.fx ? { fx: s.fx } : {}),
    ...(i === 0 && texts.length ? { texts } : {}),
    ...(i === 0 && overlays.length ? { overlays } : {}),
    ...(i === 0 && audios.length ? { audios } : {}),
    ...(i === 0 && shapes.length ? { shapes } : {}),
  }));
}

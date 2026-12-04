/**
 * Preset per categoria: ogni tipo di lavoro ha la sua durata, il suo modo di scegliere le clip,
 * il suo ritmo di montaggio e la sua transizione.
 */

import type { Clip } from "./data";
import { wholeClip, type Segment } from "./segments";
import type { Transition } from "./transitions";

export type PresetId =
  | "auto"
  | "matrimonio"
  | "commercial"
  | "musica"
  | "sport"
  | "viaggi"
  | "documentario"
  | "moda"
  | "immobiliare"
  | "social";

export type Weights = { quality: number; motion: number; variety: number };

export type Preset = {
  id: PresetId;
  label: string;
  /** Riga breve sotto il nome. */
  hint: string;
  /** Stile di montaggio, come appare nel Generatore. */
  style: string;
  length: 30 | 60 | 90;
  /** Pesi in percentuale (somma 100). */
  weights: Weights;
  transition: Transition;
  /** Secondi massimi di ogni clip nel reel; null = clip intere. */
  maxClip: number | null;
  /** Bonus alle clip verticali (per i social). */
  preferVertical?: boolean;
  /** Due colori per l'anteprima del preset. */
  colors: [string, string];
};

export const PRESETS: Preset[] = [
  {
    id: "auto",
    label: "Automatico",
    hint: "Le clip migliori, intere",
    style: "Cinematico · tagli sul beat",
    length: 60,
    weights: { quality: 50, motion: 30, variety: 20 },
    transition: "taglio",
    maxClip: null,
    colors: ["#2e5bc9", "#8fb1f5"],
  },
  {
    id: "matrimonio",
    label: "Matrimonio ed eventi",
    hint: "Emozionale, dissolvenze",
    style: "Emozionale · dissolvenze morbide",
    length: 90,
    weights: { quality: 60, motion: 15, variety: 25 },
    transition: "dissolvenza",
    maxClip: 7,
    colors: ["#8a7a6a", "#f1e6d6"],
  },
  {
    id: "commercial",
    label: "Spot e commercial",
    hint: "Ritmo serrato, tagli secchi",
    style: "Ritmo serrato · tagli secchi",
    length: 30,
    weights: { quality: 60, motion: 25, variety: 15 },
    transition: "taglio",
    maxClip: 3,
    colors: ["#5a3a2a", "#e0a060"],
  },
  {
    id: "musica",
    label: "Musica e live",
    hint: "Energia, whip veloci",
    style: "Energico · whip sul beat",
    length: 60,
    weights: { quality: 30, motion: 55, variety: 15 },
    transition: "whip",
    maxClip: 2.5,
    colors: ["#3a1e4f", "#e0528a"],
  },
  {
    id: "sport",
    label: "Sport e action",
    hint: "Azione, tagli rapidissimi",
    style: "Adrenalinico · tagli rapidi",
    length: 30,
    weights: { quality: 30, motion: 60, variety: 10 },
    transition: "whip",
    maxClip: 2,
    colors: ["#1f4a2a", "#8fd16a"],
  },
  {
    id: "viaggi",
    label: "Viaggi e paesaggi",
    hint: "Respiro ampio, panorami",
    style: "Contemplativo · dissolvenze lunghe",
    length: 60,
    weights: { quality: 55, motion: 15, variety: 30 },
    transition: "dissolvenza",
    maxClip: 5,
    colors: ["#2e5a7a", "#9cd3e9"],
  },
  {
    id: "documentario",
    label: "Documentario e interviste",
    hint: "Racconto, inquadrature lunghe",
    style: "Narrativo · tagli puliti",
    length: 90,
    weights: { quality: 55, motion: 10, variety: 35 },
    transition: "taglio",
    maxClip: 8,
    colors: ["#3d3a33", "#b8a98a"],
  },
  {
    id: "moda",
    label: "Moda e beauty",
    hint: "Elegante, dettagli curati",
    style: "Elegante · dissolvenze rapide",
    length: 30,
    weights: { quality: 65, motion: 20, variety: 15 },
    transition: "dissolvenza",
    maxClip: 3,
    colors: ["#4a2a3a", "#e8b4c8"],
  },
  {
    id: "immobiliare",
    label: "Immobiliare e architettura",
    hint: "Pulito, movimenti lenti",
    style: "Pulito · dissolvenze",
    length: 60,
    weights: { quality: 70, motion: 10, variety: 20 },
    transition: "dissolvenza",
    maxClip: 5,
    colors: ["#3a4450", "#c9d4de"],
  },
  {
    id: "social",
    label: "Social verticale",
    hint: "Reel e TikTok, 9:16",
    style: "Veloce · whip · clip verticali",
    length: 30,
    weights: { quality: 40, motion: 45, variety: 15 },
    transition: "whip",
    maxClip: 2,
    preferVertical: true,
    colors: ["#1d3f94", "#c1527a"],
  },
];

export const presetById = (id: string | null | undefined): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** Punteggio della clip secondo i pesi del preset (0-100). Senza dettaglio si usa il punteggio generale. */
export function presetScore(c: Clip, p: Preset): number {
  const b = c.breakdown;
  const base = b
    ? (b.quality * p.weights.quality + b.motion * p.weights.motion + b.variety * p.weights.variety) / 100
    : c.score;
  const bonus = p.preferVertical && /verticale/i.test(c.tags) ? 10 : 0;
  return Math.round(Math.min(100, base + bonus));
}

/**
 * Costruisce il reel con il preset: le clip migliori per il preset, ciascuna accorciata alla sua parte
 * centrale se il preset vuole un ritmo veloce, finché si raggiunge la durata. Se il materiale non basta
 * si usano le clip intere.
 */
export function buildReel(pool: Clip[], p: Preset, length: number) {
  const sorted = [...pool].sort((a, b) => presetScore(b, p) - presetScore(a, p));
  const durationOf = (c: Clip) => c.duration ?? c.seconds;
  const longest = Math.max(0, ...sorted.map(durationOf));
  /** Clip scelte con un certo limite di durata per clip. */
  const pick = (cap: number) => {
    const out: { c: Clip; len: number }[] = [];
    let total = 0;
    for (const c of sorted) {
      if (total >= length) break;
      const len = Math.min(durationOf(c), cap);
      out.push({ c, len });
      total += len;
    }
    return { out, total };
  };
  // Se con il ritmo del preset il materiale non basta, si allungano tutte le clip allo stesso modo.
  let cap = p.maxClip ?? longest;
  let picked = pick(cap);
  while (picked.total < length && cap < longest) {
    cap = Math.min(longest, cap + 0.5);
    picked = pick(cap);
  }
  // Di ogni clip si prende la parte centrale.
  const segments: Segment[] = picked.out.map(({ c, len }) => {
    const d = durationOf(c);
    const start = (d - len) / 2;
    return { ...wholeClip(c.id, d), in: start, out: start + len };
  });
  const transitions: Record<string, Transition> = {};
  if (p.transition !== "taglio") segments.slice(0, -1).forEach((s) => (transitions[s.id] = p.transition));
  return { segments, transitions };
}

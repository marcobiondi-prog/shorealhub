/**
 * Sottopancia automatici: alla prima comparsa di ogni lavoro, una scritta breve in basso con
 * lavoro, cliente e tipo (dai Lavori della Cronologia) o, in mancanza, il nome della clip ripulito.
 * Sono testi normali: si modificano o si cancellano nell'Editor. Hanno l'id che inizia con "auto-",
 * così a ogni nuova generazione si sostituiscono senza toccare i testi scritti a mano.
 */

import type { Clip } from "./data";
import { segmentSeconds, type Segment } from "./segments";
import type { TextLayer } from "./text-layers";
import { reelTimes, type Transition } from "./transitions";

export type CaptionLang = "it" | "en";

export const CAPTION_LANGS: { value: CaptionLang; label: string }[] = [
  { value: "it", label: "Italiano" },
  { value: "en", label: "English" },
];

const KIND_EN: Record<string, string> = {
  Spot: "Commercial",
  Matrimonio: "Wedding",
  Videoclip: "Music video",
  Evento: "Event",
  Documentario: "Documentary",
  Corporate: "Corporate",
  Sport: "Sport",
  Viaggio: "Travel",
  Moda: "Fashion",
  Immobiliare: "Real estate",
  Social: "Social media",
};

export const isAutoText = (l: { id: string }) => l.id.startsWith("auto-");

/** Nome di file reso leggibile; null se è solo un codice della fotocamera. */
export function cleanName(name: string): string | null {
  const s = name
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/_+|(?<=\w)-(?=\w)/g, " ")
    .replace(/\b(IMG|DSC|DSCF|MVI|VID|GOPR|GX|PXL|MOV|CLIP|C) ?\d+\b/gi, " ")
    .replace(/\b\d{6,}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length < 3 || !/[a-zà-ü]{3}/i.test(s)) return null;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Testo del sottopancia di una clip, nella lingua scelta. */
export function captionFor(c: Pick<Clip, "name" | "work">, lang: CaptionLang): { key: string; text: string } | null {
  if (c.work) {
    const w = c.work;
    const kind = w.kind && w.kind !== "Altro" ? (lang === "en" ? (KIND_EN[w.kind] ?? w.kind) : w.kind) : "";
    const head = w.title || w.client;
    const parts = [head, w.title && w.client && w.client !== w.title ? w.client : "", kind].filter(Boolean);
    return parts.length ? { key: `w:${w.id}`, text: parts.join(" · ") } : null;
  }
  const name = cleanName(c.name);
  return name ? { key: `n:${name.toLowerCase()}`, text: name } : null;
}

/**
 * Sottopancia per il montaggio: uno per lavoro, alla sua prima comparsa. Si saltano il primo e l'ultimo tratto
 * (titolo e contatti) e i tratti troppo brevi per leggere.
 */
export function lowerThirds(
  segments: Segment[],
  transitions: Record<string, Transition>,
  clips: Map<string, Pick<Clip, "name" | "work">>,
  lang: CaptionLang,
): TextLayer[] {
  const durations = segments.map(segmentSeconds);
  const { starts } = reelTimes(
    durations,
    segments.map((s) => transitions[s.id] ?? "taglio"),
  );
  const seen = new Set<string>();
  const out: TextLayer[] = [];
  segments.forEach((s, i) => {
    if (i === 0 || i === segments.length - 1 || durations[i] < 1.6) return;
    const clip = clips.get(s.clipId);
    const cap = clip && captionFor(clip, lang);
    if (!cap || seen.has(cap.key)) return;
    seen.add(cap.key);
    out.push({
      id: `auto-${i}-${Math.random().toString(36).slice(2, 6)}`,
      text: cap.text,
      start: Math.round((starts[i] + 0.25) * 100) / 100,
      dur: Math.round(Math.min(2.6, durations[i] - 0.45) * 100) / 100,
      style: "didascalia",
      anim: "sale",
      color: "#ffffff",
      size: 1,
      x: 0.5,
      y: 0.86,
    });
  });
  return out;
}

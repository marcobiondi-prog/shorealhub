/**
 * Cronologia: showreel salvati e lavori.
 *
 * Senza nuove tabelle. Uno showreel salvato è una versione del reel che porta un segno (`saved`) sul primo
 * elemento della timeline; togliere il segno lo toglie dalla cronologia. Un lavoro (cliente, tipo, data) è
 * un'etichetta sulle clip che gli appartengono: esiste finché ha almeno una clip.
 */

import type { AspectId } from "./export";

export type SavedKind = "salvato" | "generato" | "esportato";

export type SavedMark = {
  label: string;
  /** Data e ora del salvataggio, ISO. */
  at: string;
  format: AspectId;
  kind: SavedKind;
};

export const SAVED_KINDS: Record<SavedKind, string> = {
  salvato: "Salvato",
  generato: "Generato",
  esportato: "Esportato",
};

const FORMAT_IDS: AspectId[] = ["16:9", "9:16", "1:1", "2.39:1"];

export function parseSavedMark(raw: unknown): SavedMark | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.label !== "string" || typeof o.at !== "string") return null;
  const format = FORMAT_IDS.includes(o.format as AspectId) ? (o.format as AspectId) : "16:9";
  const kind = o.kind === "generato" || o.kind === "esportato" ? o.kind : "salvato";
  return { label: o.label.slice(0, 80), at: o.at, format, kind };
}

export type Work = {
  id: string;
  title: string;
  client: string;
  kind: string;
  /** Data del lavoro, AAAA-MM-GG (può essere vuota). */
  date: string;
};

export const WORK_KINDS = [
  "Spot",
  "Matrimonio",
  "Videoclip",
  "Evento",
  "Documentario",
  "Corporate",
  "Sport",
  "Viaggio",
  "Moda",
  "Immobiliare",
  "Social",
  "Altro",
];

const WORK_PREFIX = "lavoro:";

export const newWorkId = () => Math.random().toString(36).slice(2, 10);

export function workFromTags(tags: string[]): Work | null {
  const raw = tags.find((t) => t.startsWith(WORK_PREFIX));
  if (!raw) return null;
  try {
    const o = JSON.parse(raw.slice(WORK_PREFIX.length)) as Record<string, unknown>;
    if (typeof o.id !== "string") return null;
    const s = (v: unknown) => (typeof v === "string" ? v : "");
    return { id: o.id, title: s(o.title), client: s(o.client), kind: s(o.kind), date: s(o.date) };
  } catch {
    return null;
  }
}

/** Etichette della clip con il lavoro indicato (o senza lavoro, con `null`). */
export const tagsWithWork = (tags: string[], work: Work | null) => [
  ...tags.filter((t) => !t.startsWith(WORK_PREFIX)),
  ...(work ? [WORK_PREFIX + JSON.stringify(work)] : []),
];

/** Etichette da mostrare: quelle del lavoro restano nascoste. */
export const visibleTags = (tags: string[]) => tags.filter((t) => !t.startsWith(WORK_PREFIX));

/** Lavori ricavati dalle clip, dal più recente; senza data in fondo. */
export function worksOf(clips: { id: string; work?: Work | null }[]): (Work & { clipIds: string[] })[] {
  const map = new Map<string, Work & { clipIds: string[] }>();
  for (const c of clips) {
    if (!c.work) continue;
    const w = map.get(c.work.id);
    if (w) w.clipIds.push(c.id);
    else map.set(c.work.id, { ...c.work, clipIds: [c.id] });
  }
  return [...map.values()].sort(
    (a, b) => (b.date || "0").localeCompare(a.date || "0") || a.title.localeCompare(b.title),
  );
}

export function formatDate(iso: string, withTime = false) {
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

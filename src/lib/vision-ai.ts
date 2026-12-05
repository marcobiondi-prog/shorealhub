"use client";

/**
 * Analisi avanzata (facoltativa): un modello di visione (CLIP) gira nel browser, senza costi e senza
 * inviare immagini a nessuno. Per ogni clip calcola un'impronta della scena (vettore) da cui si ricavano:
 * inquadrature quasi uguali, scene adatte alla categoria e valore estetico.
 * Il modello (circa 89 MB) si scarica la prima volta e poi resta nella cache del browser.
 */

import type { PresetId } from "./presets";

export const AI_MODEL = "Xenova/clip-vit-base-patch32";
export const AI_MODEL_MB = 89;

/** Impronta salvata con la clip: vettore normalizzato in interi da -127 a 127, e voto estetico 0-100. */
export type AiInfo = { emb: number[]; aes: number };

type Prompts = {
  categories: Record<string, number[][]>;
  aesthetic: { good: number[][]; bad: number[][] };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- la libreria si carica solo quando serve
type Lib = any;
let models: Promise<{ lib: Lib; processor: Lib; vision: Lib }> | null = null;
let prompts: Promise<Prompts> | null = null;

const loadPrompts = () => (prompts ??= import("./ai-prompts.json").then((m) => m.default as unknown as Prompts));

/** Carica il modello; `onProgress` riceve 0-1 durante il download (la prima volta). */
export function loadVision(onProgress?: (p: number) => void) {
  models ??= (async () => {
    const lib = await import("@huggingface/transformers");
    lib.env.allowLocalModels = false;
    const files = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (e.status !== "progress" || !e.file) return;
      files.set(e.file, { loaded: e.loaded ?? 0, total: e.total ?? 0 });
      const all = [...files.values()];
      const total = all.reduce((t, f) => t + f.total, 0);
      if (total > 0) onProgress?.(all.reduce((t, f) => t + f.loaded, 0) / total);
    };
    const [processor, vision] = await Promise.all([
      lib.AutoProcessor.from_pretrained(AI_MODEL, { progress_callback }),
      lib.CLIPVisionModelWithProjection.from_pretrained(AI_MODEL, { dtype: "q8", progress_callback }),
    ]);
    return { lib, processor, vision };
  })().catch((e) => {
    models = null;
    throw e;
  });
  return models;
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** Impronta della scena da un'immagine (URL, anche firmato). */
export async function analyzeImage(url: string): Promise<AiInfo> {
  const [{ lib, processor, vision }, p] = await Promise.all([loadVision(), loadPrompts()]);
  const image = await lib.RawImage.read(url);
  const { image_embeds } = await vision(await processor(image));
  const raw = Array.from(image_embeds.data as Float32Array);
  const norm = Math.hypot(...raw) || 1;
  const v = raw.map((x) => x / norm);
  // Estetica: quanto l'immagine somiglia a "inquadratura curata" più che a "foto scadente".
  const mean = (list: number[][]) => list.reduce((t, e) => t + dot(v, e), 0) / list.length;
  const gap = mean(p.aesthetic.good) - mean(p.aesthetic.bad);
  const aes = Math.round(Math.min(100, Math.max(0, 50 + gap * 900)));
  // Interi: 512 numeri piccoli invece di decimali lunghi nel database.
  const scale = 127 / Math.max(...v.map(Math.abs));
  return { emb: v.map((x) => Math.round(x * scale)), aes };
}

const unpack = (emb: number[]) => {
  const n = Math.hypot(...emb) || 1;
  return emb.map((x) => x / n);
};

/** Somiglianza tra due impronte (coseno, circa 0-1). */
export function similarity(a: number[], b: number[]) {
  return dot(unpack(a), unpack(b));
}

/** Pertinenza di ogni clip alla categoria, come scarto dalla media del materiale (circa -10..+10 punti). */
export async function categoryBonus(clips: { id: string; ai?: AiInfo | null }[], preset: PresetId) {
  const p = await loadPrompts();
  const list = p.categories[preset];
  const out = new Map<string, number>();
  if (!list) return out;
  const rel = clips
    .filter((c) => c.ai)
    .map((c) => {
      const v = unpack(c.ai!.emb);
      return { id: c.id, r: Math.max(...list.map((e) => dot(v, e))) };
    });
  if (rel.length < 2) return out;
  const m = rel.reduce((t, x) => t + x.r, 0) / rel.length;
  const sd = Math.sqrt(rel.reduce((t, x) => t + (x.r - m) ** 2, 0) / rel.length) || 1;
  for (const x of rel) out.set(x.id, Math.max(-10, Math.min(10, ((x.r - m) / sd) * 5)));
  return out;
}

export function parseAi(raw: unknown): AiInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.ai_emb) || o.ai_emb.length < 64 || typeof o.ai_aes !== "number") return null;
  return { emb: o.ai_emb as number[], aes: o.ai_aes };
}

export const aiColumns = (a: AiInfo) => ({ ai_emb: a.emb, ai_aes: a.aes });

/** Impronta plausibile per le clip di esempio (in demo non ci sono immagini da analizzare). */
export function demoAi(id: string, tags: string): AiInfo {
  let h = 2166136261;
  for (const ch of tags.split(" · ")[0] + id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 13), 2246822507) >>> 0) % 2001) / 1000 - 1;
  return { emb: Array.from({ length: 512 }, () => Math.round(rand() * 127)), aes: 45 + Math.round((rand() + 1) * 25) };
}

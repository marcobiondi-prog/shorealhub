/**
 * Showreel automatico: struttura da portfolio (apertura forte, corpo vario, picco sulla parte più intensa,
 * chiusura), tratti migliori di ogni clip e, se c'è musica, tagli sui battiti.
 */

import type { Clip } from "./data";
import type { Beats } from "./beats";
import { bestWindow, usesFor, type Curve } from "./moments";
import { presetScore, type Preset, type PresetId } from "./presets";
import { wholeClip, type Segment } from "./segments";
import { TRANSITION_SECONDS, type Transition } from "./transitions";
import { NO_ANIM, pickMotion, type ComboKind } from "./effects";
import { similarity } from "./vision-ai";

export type Pace = -1 | 0 | 1;
export const PACES: { value: Pace; label: string }[] = [
  { value: -1, label: "Più lento" },
  { value: 0, label: "Normale" },
  { value: 1, label: "Più veloce" },
];

/** Ritmo di montaggio per categoria: battiti tra due tagli, oppure secondi senza musica. */
const RHYTHM: Record<PresetId, { beats: number; seconds: number }> = {
  auto: { beats: 4, seconds: 2.6 },
  matrimonio: { beats: 8, seconds: 4 },
  commercial: { beats: 2, seconds: 1.7 },
  musica: { beats: 2, seconds: 1.4 },
  sport: { beats: 2, seconds: 1.3 },
  viaggi: { beats: 4, seconds: 2.6 },
  documentario: { beats: 8, seconds: 4.5 },
  moda: { beats: 4, seconds: 2.2 },
  immobiliare: { beats: 8, seconds: 4 },
  social: { beats: 2, seconds: 1.3 },
};

export type AutoClip = Clip & { curve?: Curve | null };

/** Generatore pseudo-casuale con seme: «Rigenera» cambia il seme e quindi le scelte a pari merito. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909);
    return ((s ^= s >>> 16) >>> 0) / 4294967296;
  };
}

type Slot = { dur: number; intensity: number; role: "apertura" | "corpo" | "chiusura" };

/** Durate dei tratti (slot) che riempiono il reel, con la loro intensità. */
function slots(length: number, p: Preset, beats: Beats | null, pace: Pace, rand: () => number): Slot[] {
  const r = RHYTHM[p.id];
  const out: Slot[] = [];
  if (beats && beats.times.length > 8) {
    const k = Math.max(1, Math.round(r.beats * 2 ** -pace));
    const t = beats.times;
    // Tagli sui battiti: l'apertura dura il doppio, per lasciar respirare la prima immagine.
    const cuts: number[] = [0];
    let i = 2 * k;
    while (i < t.length && t[i] < length - 0.5) {
      cuts.push(t[i]);
      i += k;
    }
    // La chiusura arriva al battito più vicino alla durata scelta (o alla fine del materiale ritmico).
    const end = t.find((x) => x >= length - 0.25) ?? length;
    if (end - cuts[cuts.length - 1] < (k * 60) / beats.bpm / 2 && cuts.length > 1) cuts.pop();
    cuts.push(end);
    for (let j = 0; j < cuts.length - 1; j++) {
      const a = cuts[j];
      const b = cuts[j + 1];
      const idx = t.filter((x) => x >= a && x < b).map((x) => t.indexOf(x));
      const intensity = idx.length ? idx.reduce((s, q) => s + beats.energy[q], 0) / idx.length : 0.5;
      out.push({ dur: b - a, intensity, role: j === 0 ? "apertura" : j === cuts.length - 2 ? "chiusura" : "corpo" });
    }
    return out;
  }
  // Senza musica: ritmo della categoria con una leggera variazione, e un arco che sale fino a circa il 70%.
  const base = r.seconds * 2 ** (-pace * 0.6);
  let t = 0;
  while (t < length - 0.3) {
    const first = out.length === 0;
    let dur = first ? base * 1.6 : base * (0.85 + rand() * 0.3);
    if (length - (t + dur) < base * 0.8) dur = length - t;
    const mid = (t + dur / 2) / length;
    out.push({
      dur,
      intensity: Math.sin(Math.min(1, mid / 0.7) * Math.PI * 0.5) * (mid > 0.85 ? 0.6 : 1),
      role: "corpo",
    });
    t += dur;
  }
  if (out.length) {
    out[0].role = "apertura";
    if (out.length > 1) {
      out[out.length - 1].role = "chiusura";
      out[out.length - 1].dur = Math.max(out[out.length - 1].dur, base * 1.4);
    }
  }
  return out;
}

/** Soglia oltre la quale due inquadrature sono quasi uguali (analisi AI). */
const NEAR = 0.93;
const near = (a: Clip, b: Clip) => !!a.ai && !!b.ai && a.id !== b.id && similarity(a.ai.emb, b.ai.emb) > NEAR;

const dist = (a: Clip, b: Clip) => {
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  const x = [...hex(a.colors[0]), ...hex(a.colors[1])];
  const y = [...hex(b.colors[0]), ...hex(b.colors[1])];
  return Math.hypot(...x.map((v, i) => v - y[i]));
};

/** Costruisce il reel. `seed` cambia le scelte a pari merito; `pace` accelera o rallenta i tagli. */
export function autoReel(
  pool: AutoClip[],
  p: Preset,
  length: number,
  opts: {
    beats?: Beats | null;
    seed?: number;
    pace?: Pace;
    /** Analisi AI: punti in più o in meno per pertinenza alla categoria. */
    bonus?: Map<string, number>;
  } = {},
): { segments: Segment[]; transitions: Record<string, Transition> } {
  if (pool.length === 0) return { segments: [], transitions: {} };
  const rand = rng(opts.seed ?? 1);
  const pace = opts.pace ?? 0;
  const plan = slots(length, p, opts.beats ?? null, pace, rand);
  const durationOf = (c: Clip) => c.duration ?? c.seconds;
  // Un pizzico di caso nei voti: a ogni «Rigenera» cambia l'ordine tra clip di valore simile.
  const noise = new Map(pool.map((c) => [c.id, (rand() - 0.5) * 12]));
  const value = (c: Clip) => presetScore(c, p) + (noise.get(c.id) ?? 0) + (opts.bonus?.get(c.id) ?? 0);
  // Con l'analisi AI conta anche il valore estetico: decide soprattutto l'apertura.
  const quality = (c: Clip) =>
    (c.breakdown?.quality ?? c.score) + (noise.get(c.id) ?? 0) + (c.ai ? (c.ai.aes - 50) * 0.3 : 0);
  const motion = (c: Clip) => c.breakdown?.motion ?? 50;
  const avgDur = plan.reduce((s, x) => s + x.dur, 0) / Math.max(1, plan.length);

  // Usi disponibili: ogni clip una volta; le clip lunghe anche due o tre, con tratti diversi, se il materiale manca.
  const sorted = [...pool].sort((a, b) => value(b) - value(a));
  // Inquadrature quasi uguali (analisi AI): si tiene la migliore, se il materiale basta senza le altre.
  const unique = sorted.filter((c, i) => !sorted.slice(0, i).some((d) => near(c, d)));
  const ranked = unique.length >= plan.length ? unique : sorted;
  const uses = new Map(ranked.map((c) => [c.id, 1]));
  let available = ranked.length;
  for (let round = 2; available < plan.length && round <= 3; round++)
    for (const c of ranked) {
      if (available >= plan.length) break;
      if (usesFor(durationOf(c), avgDur) >= round) {
        uses.set(c.id, round);
        available++;
      }
    }
  // Se ancora non basta, il reel si accorcia: meglio corto che ripetitivo.
  const plan2 = plan.slice(0, Math.max(1, Math.min(plan.length, available)));
  if (plan2.length < plan.length && plan2.length > 1) plan2[plan2.length - 1].role = "chiusura";

  const left = new Map(uses);
  const take = (c: Clip) => left.set(c.id, (left.get(c.id) ?? 0) - 1);
  const free = () => ranked.filter((c) => (left.get(c.id) ?? 0) > 0);
  const assigned: (AutoClip | null)[] = plan2.map(() => null);

  // Apertura: l'immagine più forte. Chiusura: la migliore tra le rimanenti, un po' più calma.
  const opener = [...free()].sort((a, b) => quality(b) - quality(a))[0];
  assigned[0] = opener;
  take(opener);
  if (plan2.length > 1) {
    const closer = free()
      .filter((c) => c.id !== opener.id)
      .sort((a, b) => quality(b) - motion(b) * 0.2 - (quality(a) - motion(a) * 0.2))[0];
    if (closer) {
      assigned[plan2.length - 1] = closer;
      take(closer);
    }
  }
  // Corpo: le scene più dinamiche ai tratti più intensi, scegliendo tra le clip di valore più alto.
  const body = plan2.map((s, i) => ({ s, i })).filter(({ i }) => !assigned[i]);
  const byIntensity = [...body].sort((a, b) => b.s.intensity - a.s.intensity);
  const pick = free()
    .flatMap((c) => Array.from({ length: left.get(c.id) ?? 0 }, (_, k) => ({ c, k })))
    .sort((a, b) => a.k - b.k || value(b.c) - value(a.c))
    .slice(0, body.length)
    .sort((a, b) => motion(b.c) - motion(a.c));
  byIntensity.forEach(({ i }, n) => {
    const c = pick[n]?.c ?? null;
    assigned[i] = c;
    if (c) take(c);
  });

  // Varietà: niente stessa clip o colori quasi uguali uno dopo l'altro, scambiando con un tratto vicino.
  for (let pass = 0; pass < 3; pass++)
    for (let i = 1; i < assigned.length - 1; i++) {
      const a = assigned[i - 1];
      const b = assigned[i];
      if (!a || !b) continue;
      if (a.id !== b.id && dist(a, b) > 40 && !near(a, b)) continue;
      for (let j = i + 1; j < assigned.length - 1; j++) {
        const c = assigned[j];
        if (!c || c.id === a.id || dist(a, c) <= 40 || near(a, c)) continue;
        const nb = assigned[j - 1];
        const na = assigned[j + 1];
        if ((nb && nb.id === b.id && j - 1 !== i) || (na && na.id === b.id)) continue;
        assigned[i] = c;
        assigned[j] = b;
        break;
      }
    }

  // Tratti: per ogni posto, il momento migliore della clip lungo quanto serve, mai lo stesso due volte.
  const usedRanges = new Map<string, [number, number][]>();
  const segments: Segment[] = [];
  // Foto: un movimento lento, mai uguale a quello della foto precedente.
  let lastMotion: ComboKind | null = null;
  plan2.forEach((slot, i) => {
    const c = assigned[i];
    if (!c) return;
    const d = durationOf(c);
    // Con una transizione, la clip dura un po' di più: la sovrapposizione non sposta il taglio dal battito.
    const ov = i < plan2.length - 1 ? Math.min(TRANSITION_SECONDS[p.transition], slot.dur / 2) : 0;
    const len = Math.min(d, slot.dur + ov);
    const w = bestWindow(c.curve, d, len, usedRanges.get(c.id));
    usedRanges.set(c.id, [...(usedRanges.get(c.id) ?? []), [w.start, w.start + len]]);
    const n = usedRanges.get(c.id)!.length;
    const seg = wholeClip(c.id, d, n === 1 ? c.id : `${c.id}~${n}`);
    let anim = seg.anim;
    if (c.photo) {
      let motion = pickMotion(c.tags, rand);
      if (motion === lastMotion) motion = pickMotion(c.tags, rand);
      lastMotion = motion;
      anim = { ...NO_ANIM, combo: motion };
    }
    segments.push({ ...seg, in: w.start, out: w.start + len, ...(anim ? { anim } : {}) });
  });

  const transitions: Record<string, Transition> = {};
  if (p.transition !== "taglio") segments.slice(0, -1).forEach((s) => (transitions[s.id] = p.transition));
  return { segments, transitions };
}

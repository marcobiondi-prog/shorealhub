/**
 * Filtri pronti e animazioni delle clip: condivisi da monitor dell'Editor, Player ed esportazione,
 * così il file esportato è uguale all'anteprima.
 */

export type LookId =
  | "nessuno"
  | "cinematico"
  | "caldo"
  | "freddo"
  | "vintage"
  | "bn"
  | "desaturato"
  | "contrasto"
  | "notte"
  | "pop";

/** Filtri pronti: filtri CSS (validi anche per il canvas dell'esportazione). */
export const LOOKS: { id: LookId; label: string; css: string }[] = [
  { id: "nessuno", label: "Originale", css: "" },
  { id: "cinematico", label: "Cinematico", css: "contrast(1.15) saturate(1.15) sepia(0.18) hue-rotate(-8deg)" },
  { id: "caldo", label: "Caldo", css: "sepia(0.3) saturate(1.25) hue-rotate(-12deg) brightness(1.03)" },
  { id: "freddo", label: "Freddo", css: "saturate(0.85) hue-rotate(12deg) brightness(1.05) contrast(1.05)" },
  { id: "vintage", label: "Vintage", css: "sepia(0.5) contrast(0.9) brightness(1.06) saturate(0.8)" },
  { id: "bn", label: "Bianco e nero", css: "grayscale(1) contrast(1.15)" },
  { id: "desaturato", label: "Desaturato", css: "saturate(0.45) contrast(1.05)" },
  { id: "contrasto", label: "Contrasto forte", css: "contrast(1.4) saturate(1.2)" },
  { id: "notte", label: "Notte", css: "brightness(0.8) saturate(0.7) hue-rotate(18deg) contrast(1.1)" },
  { id: "pop", label: "Pop", css: "saturate(1.7) contrast(1.1) brightness(1.04)" },
];

export const lookCss = (id: LookId | undefined) => LOOKS.find((l) => l.id === id)?.css ?? "";

export type AnimKind =
  | "nessuna"
  | "dissolvenza"
  | "zoom-in"
  | "zoom-out"
  | "sinistra"
  | "destra"
  | "alto"
  | "basso"
  | "sfocatura"
  | "rotazione"
  | "rimbalzo"
  | "flash";

export type ComboKind = "nessuna" | "kenburns" | "pulsazione" | "oscillazione";

export type Anim = {
  in: AnimKind;
  out: AnimKind;
  combo: ComboKind;
  /** Durata di entrata e uscita, in secondi. */
  dur: number;
};

export const NO_ANIM: Anim = { in: "nessuna", out: "nessuna", combo: "nessuna", dur: 0.5 };

export const ANIMS: { id: AnimKind; label: string }[] = [
  { id: "nessuna", label: "Nessuna" },
  { id: "dissolvenza", label: "Dissolvenza" },
  { id: "zoom-in", label: "Zoom in" },
  { id: "zoom-out", label: "Zoom out" },
  { id: "sinistra", label: "Da sinistra" },
  { id: "destra", label: "Da destra" },
  { id: "alto", label: "Dall'alto" },
  { id: "basso", label: "Dal basso" },
  { id: "sfocatura", label: "Sfocatura" },
  { id: "rotazione", label: "Rotazione" },
  { id: "rimbalzo", label: "Rimbalzo" },
  { id: "flash", label: "Flash" },
];

/** In uscita le direzioni si leggono al contrario. */
export const animLabel = (id: AnimKind, edge: "in" | "out") => {
  if (edge === "out") {
    const out: Partial<Record<AnimKind, string>> = {
      sinistra: "Verso sinistra",
      destra: "Verso destra",
      alto: "Verso l'alto",
      basso: "Verso il basso",
    };
    if (out[id]) return out[id]!;
  }
  return ANIMS.find((a) => a.id === id)?.label ?? id;
};

export const COMBOS: { id: ComboKind; label: string }[] = [
  { id: "nessuna", label: "Nessuna" },
  { id: "kenburns", label: "Ken Burns" },
  { id: "pulsazione", label: "Pulsazione" },
  { id: "oscillazione", label: "Oscillazione" },
];

export const hasAnim = (a: Anim | undefined) =>
  !!a && (a.in !== "nessuna" || a.out !== "nessuna" || a.combo !== "nessuna");

/** Aspetto della clip in un fotogramma: spostamenti in frazioni di larghezza/altezza, sfocatura in frazioni di larghezza. */
export type Frame = {
  opacity: number;
  scale: number;
  x: number;
  y: number;
  rotate: number;
  blur: number;
  flash: number;
};

export const IDENTITY: Frame = { opacity: 1, scale: 1, x: 0, y: 0, rotate: 0, blur: 0, flash: 0 };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
const easeOutBack = (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;

/**
 * Effetto di un'animazione a metà strada: `k` va da 1 (inizio dell'entrata o fine dell'uscita) a 0 (clip ferma).
 * `sign` inverte le direzioni in uscita, così "sinistra" entra da sinistra ed esce verso sinistra.
 */
function edgeFrame(kind: AnimKind, k: number, p: number, sign: 1 | -1): Partial<Frame> {
  switch (kind) {
    case "dissolvenza":
      return { opacity: 1 - k };
    case "zoom-in":
      return { scale: 1 - 0.35 * k, opacity: 1 - k * 0.6 };
    case "zoom-out":
      return { scale: 1 + 0.4 * k, opacity: 1 - k * 0.6 };
    case "sinistra":
      return { x: -k * sign };
    case "destra":
      return { x: k * sign };
    case "alto":
      return { y: -k * sign };
    case "basso":
      return { y: k * sign };
    case "sfocatura":
      return { blur: 0.04 * k, opacity: 1 - k * 0.5 };
    case "rotazione":
      return { rotate: -90 * k * sign, scale: 1 - 0.4 * k, opacity: 1 - k };
    case "rimbalzo":
      return { scale: 0.3 + 0.7 * easeOutBack(p) };
    case "flash":
      return { flash: k };
    default:
      return {};
  }
}

function merge(a: Frame, b: Partial<Frame>): Frame {
  return {
    opacity: a.opacity * (b.opacity ?? 1),
    scale: a.scale * (b.scale ?? 1),
    x: a.x + (b.x ?? 0),
    y: a.y + (b.y ?? 0),
    rotate: a.rotate + (b.rotate ?? 0),
    blur: Math.max(a.blur, b.blur ?? 0),
    flash: Math.max(a.flash, b.flash ?? 0),
  };
}

/** Aspetto della clip al secondo `t` (dall'inizio del segmento nel reel) di un segmento lungo `total` secondi. */
export function animFrame(a: Anim | undefined, t: number, total: number): Frame {
  if (!a || !hasAnim(a)) return IDENTITY;
  let f = IDENTITY;
  // Entrata e uscita non si sovrappongono: nelle clip brevi si dividono la durata.
  const dur = Math.max(0.05, Math.min(a.dur, total / (a.in !== "nessuna" && a.out !== "nessuna" ? 2 : 1)));
  if (a.in !== "nessuna" && t < dur) {
    const p = clamp01(t / dur);
    f = merge(f, edgeFrame(a.in, 1 - easeOut(p), p, 1));
  }
  if (a.out !== "nessuna" && t > total - dur) {
    const p = clamp01((total - t) / dur);
    f = merge(f, edgeFrame(a.out, 1 - easeOut(p), p, -1));
  }
  const u = clamp01(t / Math.max(total, 0.01));
  if (a.combo === "kenburns") f = merge(f, { scale: 1 + 0.15 * u, x: 0.025 * u });
  if (a.combo === "pulsazione") f = merge(f, { scale: 1 + 0.035 * Math.sin(2 * Math.PI * 2 * t) ** 2 });
  if (a.combo === "oscillazione") f = merge(f, { rotate: 2.5 * Math.sin(2 * Math.PI * 0.7 * t) });
  return f;
}

/** Trasformazione CSS del fotogramma (gli spostamenti in percentuale dell'elemento). */
export const frameTransform = (f: Frame) =>
  f.x || f.y || f.scale !== 1 || f.rotate
    ? `translate(${f.x * 100}%, ${f.y * 100}%) scale(${f.scale}) rotate(${f.rotate}deg)`
    : "";

/** Legge un'animazione salvata, scartando valori sconosciuti. */
export function parseAnim(x: unknown): Anim | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const kinds = ANIMS.map((k) => k.id) as string[];
  const combos = COMBOS.map((k) => k.id) as string[];
  const a: Anim = {
    in: kinds.includes(o.in as string) ? (o.in as AnimKind) : "nessuna",
    out: kinds.includes(o.out as string) ? (o.out as AnimKind) : "nessuna",
    combo: combos.includes(o.combo as string) ? (o.combo as ComboKind) : "nessuna",
    dur: typeof o.dur === "number" && Number.isFinite(o.dur) ? Math.min(2, Math.max(0.2, o.dur)) : 0.5,
  };
  return hasAnim(a) ? a : undefined;
}

export const parseLook = (x: unknown): LookId | undefined =>
  LOOKS.some((l) => l.id === x) && x !== "nessuno" ? (x as LookId) : undefined;

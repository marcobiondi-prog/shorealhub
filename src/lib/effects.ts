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

export type ComboKind =
  | "nessuna"
  | "kenburns"
  | "pulsazione"
  | "oscillazione"
  | "zoom-avanti"
  | "zoom-indietro"
  | "scorri-sinistra"
  | "scorri-destra"
  | "scorri-su"
  | "scorri-giu";

/** Movimenti lenti per le foto (e per qualsiasi clip ferma). */
export const PHOTO_MOTIONS: { id: ComboKind; label: string }[] = [
  { id: "nessuna", label: "Fermo" },
  { id: "zoom-avanti", label: "Zoom avanti" },
  { id: "zoom-indietro", label: "Zoom indietro" },
  { id: "scorri-sinistra", label: "Verso sinistra" },
  { id: "scorri-destra", label: "Verso destra" },
  { id: "scorri-su", label: "Verso l'alto" },
  { id: "scorri-giu", label: "Verso il basso" },
  { id: "kenburns", label: "Ken Burns" },
];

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
  ...PHOTO_MOTIONS.filter((m) => m.id !== "nessuna" && m.id !== "kenburns"),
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
  /** Rotazione della tinta, in gradi. */
  hue: number;
};

export const IDENTITY: Frame = { opacity: 1, scale: 1, x: 0, y: 0, rotate: 0, blur: 0, flash: 0, hue: 0 };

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

export function merge(a: Frame, b: Partial<Frame>): Frame {
  return {
    opacity: a.opacity * (b.opacity ?? 1),
    scale: a.scale * (b.scale ?? 1),
    x: a.x + (b.x ?? 0),
    y: a.y + (b.y ?? 0),
    rotate: a.rotate + (b.rotate ?? 0),
    blur: Math.max(a.blur, b.blur ?? 0),
    flash: Math.max(a.flash, b.flash ?? 0),
    hue: a.hue + (b.hue ?? 0),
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
  f = merge(f, motionFrame(a.combo, u));
  return f;
}

/** Movimento proposto in base alla forma della foto: le larghe scorrono in orizzontale, le alte in verticale. */
export function pickMotion(tags: string, rand: () => number): ComboKind {
  const options: ComboKind[] = /verticale/i.test(tags)
    ? ["scorri-su", "scorri-giu", "zoom-avanti"]
    : ["zoom-avanti", "zoom-indietro", "scorri-sinistra", "scorri-destra"];
  return options[Math.floor(rand() * options.length) % options.length];
}

/**
 * Movimento lento su tutta la durata (`u` da 0 a 1). Lo spostamento resta entro il margine dato dallo zoom,
 * così i bordi della foto non entrano mai nell'inquadratura.
 */
export function motionFrame(combo: ComboKind, u: number): Partial<Frame> {
  const e = u * u * (3 - 2 * u);
  const S = 1.12;
  const D = 0.05;
  switch (combo) {
    case "zoom-avanti":
      return { scale: 1 + 0.14 * e };
    case "zoom-indietro":
      return { scale: 1.14 - 0.14 * e };
    case "scorri-sinistra":
      return { scale: S, x: D - 2 * D * e };
    case "scorri-destra":
      return { scale: S, x: -D + 2 * D * e };
    case "scorri-su":
      return { scale: S, y: D - 2 * D * e };
    case "scorri-giu":
      return { scale: S, y: -D + 2 * D * e };
    default:
      return {};
  }
}

/** Trasformazione CSS del fotogramma (gli spostamenti in percentuale dell'elemento). */
export const frameTransform = (f: Frame) =>
  f.x || f.y || f.scale !== 1 || f.rotate
    ? `translate(${f.x * 100}%, ${f.y * 100}%) scale(${f.scale}) rotate(${f.rotate}deg)`
    : "";

/** Filtro CSS del livello: sfocatura (in px, data la larghezza) e tinta. */
export const frameFilter = (f: Frame, width: number) =>
  [f.blur ? `blur(${f.blur * width}px)` : "", f.hue ? `hue-rotate(${f.hue}deg)` : ""].filter(Boolean).join(" ");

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

// ---------------------------------------------------------------------------
// Effetti continui: restano per tutta la clip.
// ---------------------------------------------------------------------------

export type FxId = "nessuno" | "grana" | "vhs" | "vignettatura" | "glitch" | "tremolio" | "luce";

export const FXS: { id: FxId; label: string }[] = [
  { id: "nessuno", label: "Nessuno" },
  { id: "grana", label: "Grana pellicola" },
  { id: "vhs", label: "VHS" },
  { id: "vignettatura", label: "Vignettatura" },
  { id: "glitch", label: "Glitch" },
  { id: "tremolio", label: "Tremolio" },
  { id: "luce", label: "Luce calda" },
];

/** Veli disegnati sopra l'immagine. */
export type Overlay = "vignetta" | "righe" | "grana" | "luce";

export const fxOverlays = (fx: FxId | undefined): Overlay[] =>
  fx === "grana"
    ? ["grana", "vignetta"]
    : fx === "vhs"
      ? ["righe", "grana", "vignetta"]
      : fx === "vignettatura"
        ? ["vignetta"]
        : fx === "luce"
          ? ["luce"]
          : [];

/** Filtro CSS fisso dell'effetto. */
export const fxFilter = (fx: FxId | undefined) =>
  fx === "vhs" ? "saturate(1.35) contrast(1.1) sepia(0.12)" : fx === "grana" ? "contrast(1.05)" : "";

/** Numero pseudo-casuale stabile (0-1): lo stesso in anteprima ed esportazione. */
export const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Movimento dell'effetto al secondo `t` della clip. */
export function fxFrame(fx: FxId | undefined, t: number): Partial<Frame> {
  if (fx === "tremolio")
    return {
      x: 0.006 * Math.sin(t * 37) + 0.004 * Math.sin(t * 71),
      y: 0.006 * Math.sin(t * 43) + 0.003 * Math.sin(t * 89),
      scale: 1.04,
    };
  if (fx === "vhs") return { x: 0.002 * Math.sin(t * 50) };
  if (fx === "glitch") {
    // Un colpo ogni 0,7 s circa, lungo 3 fotogrammi.
    const beat = Math.floor(t / 0.7);
    const into = t - beat * 0.7;
    if (into < 0.1 && rand(beat) > 0.25) {
      const k = Math.floor(into * 30);
      return { x: (rand(beat * 7 + k) - 0.5) * 0.06, scale: 1.03, hue: 60 + rand(beat + k) * 120 };
    }
  }
  return {};
}

/** Aspetto completo della clip: animazioni ed effetto continuo. */
export const clipFrame = (seg: { anim?: Anim; fx?: FxId }, t: number, total: number) =>
  merge(animFrame(seg.anim, t, total), fxFrame(seg.fx, t));

export const parseFx = (x: unknown): FxId | undefined =>
  FXS.some((f) => f.id === x) && x !== "nessuno" ? (x as FxId) : undefined;

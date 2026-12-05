/** Transizioni tra clip: condivise da Editor, Player ed esportazione. */

export type Transition =
  | "taglio"
  | "dissolvenza"
  | "whip"
  | "zoom"
  | "rotazione"
  | "scorrimento"
  | "glitch"
  | "flash"
  | "nero";

export const TRANSITIONS: { value: Transition; label: string }[] = [
  { value: "taglio", label: "Taglio" },
  { value: "dissolvenza", label: "Dissolvenza" },
  { value: "whip", label: "Whip" },
  { value: "zoom", label: "Zoom" },
  { value: "rotazione", label: "Rotazione" },
  { value: "scorrimento", label: "Scorrimento" },
  { value: "glitch", label: "Glitch" },
  { value: "flash", label: "Flash bianco" },
  { value: "nero", label: "Dissolvenza al nero" },
];

export const isTransition = (x: unknown): x is Transition => TRANSITIONS.some((t) => t.value === x);

/** Durata della sovrapposizione tra una clip e la successiva, in secondi. */
export const TRANSITION_SECONDS: Record<Transition, number> = {
  taglio: 0,
  dissolvenza: 0.6,
  whip: 0.35,
  zoom: 0.5,
  rotazione: 0.6,
  scorrimento: 0.5,
  glitch: 0.3,
  flash: 0.4,
  nero: 0.8,
};

/**
 * Sovrapposizione effettiva dopo ogni clip: mai più di metà della clip più corta, zero dopo l'ultima.
 * `durations` e `transitions` sono nell'ordine del reel.
 */
export function overlaps(durations: number[], transitions: Transition[]): number[] {
  return durations.map((d, i) =>
    i === durations.length - 1
      ? 0
      : Math.min(TRANSITION_SECONDS[transitions[i] ?? "taglio"], d / 2, durations[i + 1] / 2),
  );
}

/** Istante di inizio di ogni clip nel reel e durata totale, tenendo conto delle sovrapposizioni. */
export function reelTimes(durations: number[], transitions: Transition[]) {
  const ov = overlaps(durations, transitions);
  const starts: number[] = [];
  let t = 0;
  durations.forEach((d, i) => {
    starts.push(t);
    t += d - ov[i];
  });
  return { starts, total: t, overlaps: ov };
}

const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

/**
 * Aspetto delle due clip a un punto `p` (0-1) della transizione. Spostamenti e sfocatura in frazioni di larghezza,
 * rotazioni in gradi; `flash` e `black` sono veli bianchi e neri sopra l'immagine (0-1).
 */
export type TransitionFrame = {
  outX: number;
  inX: number;
  outScale: number;
  inScale: number;
  outRotate: number;
  inRotate: number;
  outOpacity: number;
  inOpacity: number;
  blur: number;
  flash: number;
  black: number;
  /** Rotazione della tinta in gradi (glitch). */
  hue: number;
};

const BASE: TransitionFrame = {
  outX: 0,
  inX: 0,
  outScale: 1,
  inScale: 1,
  outRotate: 0,
  inRotate: 0,
  outOpacity: 1,
  inOpacity: 0,
  blur: 0,
  flash: 0,
  black: 0,
  hue: 0,
};

/** Numero pseudo-casuale stabile (0-1) per un intero: lo stesso in anteprima ed esportazione. */
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function transitionFrame(kind: Transition, p: number): TransitionFrame {
  const e = easeInOut(Math.min(1, Math.max(0, p)));
  const peak = 1 - Math.abs(2 * p - 1);
  const half = p >= 0.5 ? 1 : 0;
  switch (kind) {
    case "whip":
      return { ...BASE, outX: -e, inX: 1 - e, inOpacity: 1, blur: Math.sin(Math.PI * p) * 0.025 };
    case "dissolvenza":
      return { ...BASE, inOpacity: p };
    case "zoom":
      return {
        ...BASE,
        outScale: 1 + 0.6 * e,
        outOpacity: 1 - e,
        inScale: 1.4 - 0.4 * e,
        inOpacity: e,
        blur: Math.sin(Math.PI * p) * 0.02,
      };
    case "rotazione":
      return {
        ...BASE,
        outRotate: 90 * e,
        outScale: 1 - 0.5 * e,
        outOpacity: 1 - e,
        inRotate: -90 * (1 - e),
        inScale: 0.5 + 0.5 * e,
        inOpacity: e,
      };
    case "scorrimento":
      return { ...BASE, outX: -e, inX: 1 - e, inOpacity: 1 };
    case "glitch": {
      const step = Math.floor(p * 8);
      const jx = (rand(step) - 0.5) * 0.08;
      return { ...BASE, outX: jx, inX: -jx, inOpacity: half, hue: rand(step + 9) * 180, flash: peak * 0.15 };
    }
    case "flash":
      return { ...BASE, inOpacity: half, flash: peak };
    case "nero":
      return { ...BASE, inOpacity: half, black: peak };
    default:
      return { ...BASE, inOpacity: p >= 1 ? 1 : 0 };
  }
}

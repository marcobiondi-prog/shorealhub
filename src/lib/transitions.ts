/** Transizioni tra clip: condivise da Editor, Player ed esportazione. */

export type Transition = "taglio" | "dissolvenza" | "whip";

export const TRANSITIONS: { value: Transition; label: string }[] = [
  { value: "taglio", label: "Taglio" },
  { value: "dissolvenza", label: "Dissolvenza" },
  { value: "whip", label: "Whip" },
];

/** Durata della sovrapposizione tra una clip e la successiva, in secondi. */
export const TRANSITION_SECONDS: Record<Transition, number> = { taglio: 0, dissolvenza: 0.6, whip: 0.35 };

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
 * Aspetto delle due clip a un punto `p` (0-1) della transizione: opacità della clip in entrata,
 * spostamento orizzontale in frazioni di larghezza e sfocatura in frazioni di larghezza.
 */
export function transitionFrame(kind: Transition, p: number) {
  if (kind === "whip") {
    const e = easeInOut(p);
    return { outX: -e, inX: 1 - e, inOpacity: 1, blur: Math.sin(Math.PI * p) * 0.025 };
  }
  return { outX: 0, inX: 0, inOpacity: kind === "dissolvenza" ? p : p >= 1 ? 1 : 0, blur: 0 };
}

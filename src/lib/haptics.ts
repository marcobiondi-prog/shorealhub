/**
 * Feedback aptico (vibrazioni brevi) sui telefoni.
 * Android: API Vibration del browser. iPhone: Safari non la supporta, ma da iOS 18 un interruttore di sistema
 * (`<input type="checkbox" switch>`) produce un "tap" del Taptic Engine quando cambia: lo si usa nascosto.
 * Sul computer non succede nulla.
 */

export type HapticKind =
  /** Scatto leggerissimo: un cursore che cambia valore. */
  | "tick"
  /** Scelta di un'opzione (effetto, filtro, scheda). */
  | "select"
  /** Aggancio a un punto di montaggio o a un valore neutro. */
  | "snap"
  /** Azione riuscita: inserimento di un livello, taglio. */
  | "success"
  /** Azione distruttiva: eliminazione. */
  | "warn";

// Sotto i 10-15 ms molti motori di vibrazione Android non partono nemmeno: durate ben percepibili.
// Il web non permette di scegliere la potenza del motore, solo la durata: più lunga = più forte.
const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 25,
  select: 35,
  snap: 55,
  success: [45, 80, 60],
  warn: [75, 80, 75],
};

export type HapticStrength = "leggera" | "media" | "forte";
export const STRENGTHS: { id: HapticStrength; label: string }[] = [
  { id: "leggera", label: "Leggera" },
  { id: "media", label: "Media" },
  { id: "forte", label: "Forte" },
];
/** Moltiplicatore delle durate di vibrazione (le pause tra due impulsi restano uguali). */
const SCALE: Record<HapticStrength, number> = { leggera: 0.6, media: 1, forte: 1.7 };
const STRENGTH_KEY = "reelhub.haptics.strength";

export function hapticStrength(): HapticStrength {
  if (typeof window === "undefined") return "media";
  const v = localStorage.getItem(STRENGTH_KEY);
  return v === "leggera" || v === "forte" ? v : "media";
}

export function setHapticStrength(s: HapticStrength) {
  localStorage.setItem(STRENGTH_KEY, s);
  haptic("snap");
}

const scaled = (p: number | number[]) => {
  const k = SCALE[hapticStrength()];
  return Array.isArray(p) ? p.map((v, i) => (i % 2 === 0 ? Math.round(v * k) : v)) : Math.round(p * k);
};
/** Quanti "tap" su iPhone per ogni tipo (distanziati), dato che l'intensità non si sceglie. */
const IOS_TAPS: Record<HapticKind, number> = { tick: 1, select: 1, snap: 1, success: 2, warn: 3 };
/** Distanza minima tra due scatti uguali, per non far ronzare il telefono mentre si trascina. */
const MIN_GAP: Record<HapticKind, number> = { tick: 80, select: 40, snap: 100, success: 150, warn: 150 };

const KEY = "reelhub.haptics";
const last: Partial<Record<HapticKind, number>> = {};
let iosLabel: HTMLLabelElement | null = null;

export function hapticsEnabled() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}

export function setHapticsEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  if (on) haptic("success");
}

/** Il telefono può vibrare? (Android con l'API, oppure iPhone.) */
export function hapticsSupported() {
  if (typeof navigator === "undefined") return false;
  return typeof navigator.vibrate === "function" || isIOS();
}

function isIOS() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function iosTap() {
  if (!iosLabel) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.id = "reelhub-haptic";
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    iosLabel = document.createElement("label");
    iosLabel.htmlFor = input.id;
    iosLabel.setAttribute("aria-hidden", "true");
    for (const el of [input, iosLabel])
      Object.assign(el.style, { position: "fixed", left: "-9999px", width: "1px", height: "1px", opacity: "0" });
    document.body.append(input, iosLabel);
  }
  iosLabel.click();
}

export function haptic(kind: HapticKind = "select") {
  if (typeof window === "undefined" || !hapticsEnabled()) return;
  const now = performance.now();
  if (now - (last[kind] ?? -Infinity) < MIN_GAP[kind]) return;
  last[kind] = now;
  if (typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(scaled(PATTERNS[kind]));
    } catch {
      /* alcuni browser rifiutano la vibrazione senza un gesto dell'utente */
    }
    return;
  }
  if (!isIOS()) return;
  iosTap();
  for (let i = 1; i < IOS_TAPS[kind]; i++) window.setTimeout(iosTap, i * 90);
}

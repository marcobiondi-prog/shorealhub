/**
 * Livelli di testo sopra il video: scritte libere con stile, colore, posizione e animazione.
 * Le stesse regole valgono per monitor dell'Editor, Player ed esportazione: posizione in frazioni del
 * fotogramma, dimensioni in frazioni del lato corto.
 */

export type TextStyleId = "titolo" | "sottotitolo" | "didascalia" | "etichetta" | "neon" | "contorno";
export type TextAnimId = "nessuna" | "dissolvenza" | "sale" | "zoom" | "macchina" | "scorre";

export type TextLayer = {
  id: string;
  text: string;
  /** Inizio nel reel, in secondi. */
  start: number;
  /** Durata in secondi. */
  dur: number;
  style: TextStyleId;
  anim: TextAnimId;
  color: string;
  /** Moltiplicatore della dimensione dello stile (0.5-2). */
  size: number;
  /** Centro del testo, in frazioni del fotogramma (0-1). */
  x: number;
  y: number;
};

type StyleSpec = {
  id: TextStyleId;
  label: string;
  weight: number;
  /** Corpo in frazioni del lato corto del fotogramma. */
  size: number;
  upper: boolean;
  /** Spaziatura tra le lettere, in em. */
  spacing: number;
  /** Riquadro dietro il testo: scuro o del colore scelto. */
  box?: "scuro" | "colore";
  glow?: boolean;
  outline?: boolean;
};

export const TEXT_STYLES: StyleSpec[] = [
  { id: "titolo", label: "Titolo", weight: 800, size: 0.09, upper: true, spacing: 0.02 },
  { id: "sottotitolo", label: "Sottotitolo", weight: 600, size: 0.042, upper: true, spacing: 0.16 },
  { id: "didascalia", label: "Didascalia", weight: 500, size: 0.04, upper: false, spacing: 0, box: "scuro" },
  { id: "etichetta", label: "Etichetta", weight: 800, size: 0.045, upper: true, spacing: 0.04, box: "colore" },
  { id: "neon", label: "Neon", weight: 700, size: 0.075, upper: false, spacing: 0.01, glow: true },
  { id: "contorno", label: "Contorno", weight: 900, size: 0.1, upper: true, spacing: 0.02, outline: true },
];

export const TEXT_ANIMS: { id: TextAnimId; label: string }[] = [
  { id: "nessuna", label: "Nessuna" },
  { id: "dissolvenza", label: "Dissolvenza" },
  { id: "sale", label: "Sale" },
  { id: "zoom", label: "Zoom" },
  { id: "macchina", label: "Macchina da scrivere" },
  { id: "scorre", label: "Scorre" },
];

export const TEXT_COLORS = ["#ffffff", "#ffd84d", "#ff6b6b", "#6be1ff", "#b9a3ff", "#7ee08a", "#111111"];

/** Posizioni rapide. */
export const TEXT_PLACES: { label: string; y: number }[] = [
  { label: "In alto", y: 0.16 },
  { label: "Al centro", y: 0.5 },
  { label: "In basso", y: 0.84 },
];

export const MIN_TEXT = 0.5;

export const styleOf = (id: TextStyleId) => TEXT_STYLES.find((s) => s.id === id) ?? TEXT_STYLES[0];

export function newTextLayer(start: number, total: number, patch: Partial<TextLayer> = {}): TextLayer {
  const dur = Math.max(MIN_TEXT, Math.min(3, total - start || 3));
  return {
    id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    text: "Il tuo testo",
    start: Math.max(0, Math.min(start, Math.max(0, total - dur))),
    dur,
    style: "titolo",
    anim: "dissolvenza",
    color: "#ffffff",
    size: 1,
    x: 0.5,
    y: 0.5,
    ...patch,
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (p: number) => 1 - (1 - p) ** 3;

/** Scuro o chiaro, per leggere il testo sopra un riquadro del colore scelto. */
export const inkOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
};

export type TextFrame = {
  opacity: number;
  /** Spostamento in frazioni della larghezza. */
  dx: number;
  /** Spostamento in frazioni del lato corto. */
  dy: number;
  scale: number;
  /** Testo visibile (la macchina da scrivere lo scopre poco a poco). */
  text: string;
};

/** Stato del livello all'istante `t` del reel; null se non è in scena. */
export function textFrame(layer: TextLayer, t: number): TextFrame | null {
  const local = t - layer.start;
  if (local < 0 || local > layer.dur) return null;
  const edge = Math.min(0.5, layer.dur / 3);
  const pin = ease(clamp01(local / edge));
  const pout = ease(clamp01((layer.dur - local) / edge));
  const shown = styleOf(layer.style).upper ? layer.text.toUpperCase() : layer.text;
  const f: TextFrame = { opacity: 1, dx: 0, dy: 0, scale: 1, text: shown };
  switch (layer.anim) {
    case "dissolvenza":
      f.opacity = Math.min(pin, pout);
      break;
    case "sale":
      f.opacity = Math.min(pin, pout);
      f.dy = (1 - pin) * 0.08 - (1 - pout) * 0.04;
      break;
    case "zoom":
      f.opacity = Math.min(pin, pout);
      f.scale = 0.6 + 0.4 * pin + (1 - pout) * 0.15;
      break;
    case "macchina": {
      const typing = Math.min(layer.dur * 0.6, Math.max(0.3, shown.length * 0.05));
      f.text = shown.slice(0, Math.ceil(shown.length * clamp01(local / typing)));
      f.opacity = pout;
      break;
    }
    case "scorre":
      f.opacity = Math.min(pin, pout);
      f.dx = -(1 - pin) * 0.25 + (1 - pout) * 0.25;
      break;
  }
  return f;
}

/** Misure comuni a DOM e canvas, in pixel, per un fotogramma `w`×`h`. */
export function textMetrics(layer: TextLayer, w: number, h: number) {
  const s = styleOf(layer.style);
  const unit = Math.min(w, h);
  const fontSize = s.size * layer.size * unit;
  return {
    spec: s,
    fontSize,
    lineHeight: fontSize * 1.15,
    padX: s.box ? fontSize * 0.5 : 0,
    padY: s.box ? fontSize * 0.22 : 0,
  };
}

/** Lettura dal database: scarta i livelli non validi. */
export function parseTextLayers(raw: unknown): TextLayer[] {
  if (!Array.isArray(raw)) return [];
  const styles = new Set(TEXT_STYLES.map((s) => s.id));
  const anims = new Set(TEXT_ANIMS.map((a) => a.id));
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.text !== "string") return [];
    return [
      {
        id: o.id,
        text: o.text.slice(0, 200),
        start: Math.max(0, num(o.start, 0)),
        dur: Math.max(MIN_TEXT, num(o.dur, 3)),
        style: styles.has(o.style as TextStyleId) ? (o.style as TextStyleId) : "titolo",
        anim: anims.has(o.anim as TextAnimId) ? (o.anim as TextAnimId) : "nessuna",
        color: typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#ffffff",
        size: Math.max(0.5, Math.min(2, num(o.size, 1))),
        x: clamp01(num(o.x, 0.5)),
        y: clamp01(num(o.y, 0.5)),
      },
    ];
  });
}

/** Disegna i livelli di testo sul fotogramma esportato. */
export function drawTextLayers(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, layers: TextLayer[]) {
  const family = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "system-ui";
  for (const layer of layers) {
    const f = textFrame(layer, t);
    if (!f || f.opacity <= 0 || !f.text.trim()) continue;
    const { spec, fontSize, lineHeight, padX, padY } = textMetrics(layer, w, h);
    const lines = f.text.split("\n");
    ctx.save();
    ctx.globalAlpha = f.opacity;
    ctx.translate(layer.x * w + f.dx * w, layer.y * h + f.dy * Math.min(w, h));
    ctx.scale(f.scale, f.scale);
    ctx.font = `${spec.weight} ${fontSize}px ${family}`;
    if ("letterSpacing" in ctx)
      (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spec.spacing * fontSize}px`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const widths = lines.map((l) => ctx.measureText(l).width);
    const blockW = Math.max(...widths) + padX * 2;
    const blockH = lines.length * lineHeight + padY * 2;
    if (spec.box) {
      ctx.fillStyle = spec.box === "scuro" ? "rgba(0,0,0,0.62)" : layer.color;
      const r = fontSize * 0.25;
      ctx.beginPath();
      ctx.roundRect(-blockW / 2, -blockH / 2, blockW, blockH, r);
      ctx.fill();
    }
    const fill = spec.box === "colore" ? inkOn(layer.color) : layer.color;
    lines.forEach((line, i) => {
      const y = -blockH / 2 + padY + lineHeight * (i + 0.5);
      if (spec.outline) {
        ctx.lineWidth = fontSize * 0.06;
        ctx.strokeStyle = layer.color;
        ctx.lineJoin = "round";
        ctx.strokeText(line, 0, y);
        return;
      }
      if (spec.glow) {
        ctx.shadowColor = layer.color;
        ctx.shadowBlur = fontSize * 0.5;
        ctx.fillStyle = layer.color;
        ctx.fillText(line, 0, y);
        ctx.shadowBlur = fontSize * 0.15;
        ctx.fillStyle = "#ffffff";
      } else if (!spec.box) {
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = fontSize * 0.35;
        ctx.shadowOffsetY = fontSize * 0.05;
        ctx.fillStyle = fill;
      } else {
        ctx.fillStyle = fill;
      }
      ctx.fillText(line, 0, y);
    });
    ctx.restore();
  }
}

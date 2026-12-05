/**
 * Sticker e forme sopra il montaggio: frecce, cerchi, riquadri, barre, stelle, fumetti ed emoji.
 * Ogni forma è un tracciato SVG nel suo riquadro (`vb`): lo stesso tracciato si disegna nel DOM (monitor,
 * Player) e sul canvas dell'esportazione tramite Path2D, così il risultato coincide.
 */

export type ShapeKind =
  | "freccia"
  | "cerchio"
  | "riquadro"
  | "barra"
  | "linea"
  | "stella"
  | "cuore"
  | "fumetto"
  | "spunta"
  | "emoji";
export type ShapeAnimId = "nessuna" | "dissolvenza" | "pop" | "scorre" | "pulsa" | "dondola";

export type ShapeLayer = {
  id: string;
  kind: ShapeKind;
  /** Solo per gli sticker emoji. */
  emoji: string;
  start: number;
  dur: number;
  color: string;
  /** Piena (true) o solo contorno. */
  filled: boolean;
  /** Centro, in frazioni del fotogramma. */
  x: number;
  y: number;
  /** Larghezza, in frazioni della larghezza del fotogramma. */
  size: number;
  /** Rotazione in gradi. */
  rotation: number;
  opacity: number;
  anim: ShapeAnimId;
};

type ShapeSpec = {
  id: Exclude<ShapeKind, "emoji">;
  label: string;
  /** Riquadro del tracciato: larghezza e altezza. */
  vb: [number, number];
  path: string;
  /** Si può scegliere tra piena e contorno. */
  fillable: boolean;
  /** Piena di partenza. */
  filled: boolean;
};

/** Spessore del contorno, nelle unità del riquadro. */
export const STROKE = 6;

export const SHAPES: ShapeSpec[] = [
  {
    id: "freccia",
    label: "Freccia",
    vb: [100, 50],
    path: "M4 18 H62 V5 L96 25 L62 45 V32 H4 Z",
    fillable: true,
    filled: true,
  },
  {
    id: "cerchio",
    label: "Cerchio",
    vb: [100, 100],
    path: "M50 5 A45 45 0 1 1 49.99 5 Z",
    fillable: true,
    filled: false,
  },
  { id: "riquadro", label: "Riquadro", vb: [100, 70], path: "M5 5 H95 V65 H5 Z", fillable: true, filled: false },
  {
    id: "barra",
    label: "Barra",
    vb: [100, 18],
    path: "M3 0 H97 Q100 0 100 3 V15 Q100 18 97 18 H3 Q0 18 0 15 V3 Q0 0 3 0 Z",
    fillable: false,
    filled: true,
  },
  { id: "linea", label: "Sottolineatura", vb: [100, 12], path: "M4 6 H96", fillable: false, filled: false },
  {
    id: "stella",
    label: "Stella",
    vb: [100, 96],
    path: "M50 4 L61.5 37 L96 37.5 L68.5 58.5 L78.5 92 L50 72 L21.5 92 L31.5 58.5 L4 37.5 L38.5 37 Z",
    fillable: true,
    filled: true,
  },
  {
    id: "cuore",
    label: "Cuore",
    vb: [100, 90],
    path: "M50 86 C20 64 4 48 4 28 C4 13 15 4 28 4 C38 4 46 10 50 19 C54 10 62 4 72 4 C85 4 96 13 96 28 C96 48 80 64 50 86 Z",
    fillable: true,
    filled: true,
  },
  {
    id: "fumetto",
    label: "Fumetto",
    vb: [100, 80],
    path: "M14 4 H86 Q96 4 96 14 V48 Q96 58 86 58 H40 L22 76 L26 58 H14 Q4 58 4 48 V14 Q4 4 14 4 Z",
    fillable: true,
    filled: false,
  },
  { id: "spunta", label: "Spunta", vb: [100, 76], path: "M6 40 L36 70 L94 8", fillable: false, filled: false },
];

export const EMOJIS = ["🔥", "😍", "😂", "👍", "❤️", "⭐", "🎬", "📍", "✅", "👉", "💯", "🎉"];

export const SHAPE_ANIMS: { id: ShapeAnimId; label: string }[] = [
  { id: "nessuna", label: "Nessuna" },
  { id: "dissolvenza", label: "Dissolvenza" },
  { id: "pop", label: "Pop" },
  { id: "scorre", label: "Scorre" },
  { id: "pulsa", label: "Pulsa" },
  { id: "dondola", label: "Dondola" },
];

export const SHAPE_COLORS = ["#ff5c5c", "#ffd84d", "#ffffff", "#6be1ff", "#7ee08a", "#b9a3ff", "#111111"];

export const SHAPE_PLACES: { label: string; x: number; y: number }[] = [
  { label: "Alto a sinistra", x: 0.2, y: 0.2 },
  { label: "Alto a destra", x: 0.8, y: 0.2 },
  { label: "Centro", x: 0.5, y: 0.5 },
  { label: "Basso a sinistra", x: 0.2, y: 0.8 },
  { label: "Basso a destra", x: 0.8, y: 0.8 },
];

export const MIN_SHAPE = 0.3;

export const shapeSpec = (kind: ShapeKind) => SHAPES.find((s) => s.id === kind) ?? null;

/** Proporzioni (larghezza/altezza) della forma. */
export const shapeAspect = (l: Pick<ShapeLayer, "kind">) => {
  const s = shapeSpec(l.kind);
  return s ? s.vb[0] / s.vb[1] : 1;
};

export const shapeName = (l: Pick<ShapeLayer, "kind" | "emoji">) =>
  l.kind === "emoji" ? `Sticker ${l.emoji}` : (shapeSpec(l.kind)?.label ?? "Forma");

export function newShapeLayer(kind: ShapeKind, start: number, total: number, emoji = "🔥"): ShapeLayer {
  const dur = Math.max(MIN_SHAPE, Math.min(3, total - start || 3));
  const spec = shapeSpec(kind);
  const wide = kind === "barra" || kind === "linea";
  return {
    id: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    emoji,
    start: Math.max(0, Math.min(start, Math.max(0, total - dur))),
    dur,
    color: kind === "barra" ? "#111111" : kind === "emoji" ? "#ffffff" : "#ff5c5c",
    filled: spec?.filled ?? true,
    x: 0.5,
    y: kind === "barra" ? 0.84 : kind === "linea" ? 0.62 : 0.5,
    size: wide ? 0.6 : kind === "emoji" ? 0.14 : 0.22,
    rotation: 0,
    opacity: kind === "barra" ? 0.75 : 1,
    anim: kind === "emoji" ? "pop" : "dissolvenza",
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (p: number) => 1 - (1 - p) ** 3;
/** Entrata con un leggero rimbalzo oltre la misura finale. */
const back = (p: number) => {
  const c = 1.70158;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};

export type ShapeFrame = { opacity: number; scale: number; dx: number; rotate: number };

/** Stato della forma all'istante `t` del reel; null se non è in scena. */
export function shapeFrame(l: ShapeLayer, t: number): ShapeFrame | null {
  const local = t - l.start;
  if (local < 0 || local > l.dur) return null;
  const edge = Math.min(0.4, l.dur / 3);
  const pin = clamp01(local / edge);
  const pout = clamp01((l.dur - local) / edge);
  const f: ShapeFrame = { opacity: l.opacity, scale: 1, dx: 0, rotate: 0 };
  switch (l.anim) {
    case "dissolvenza":
      f.opacity *= Math.min(ease(pin), ease(pout));
      break;
    case "pop":
      f.scale = Math.max(0, back(pin)) * (0.4 + 0.6 * ease(pout));
      f.opacity *= Math.min(1, pin * 3, ease(pout));
      break;
    case "scorre":
      f.opacity *= Math.min(ease(pin), ease(pout));
      f.dx = -(1 - ease(pin)) * 0.3 + (1 - ease(pout)) * 0.3;
      break;
    case "pulsa":
      f.opacity *= Math.min(ease(pin), ease(pout));
      f.scale = 1 + 0.08 * Math.sin(local * Math.PI * 2 * 1.2);
      break;
    case "dondola":
      f.opacity *= Math.min(ease(pin), ease(pout));
      f.rotate = 8 * Math.sin(local * Math.PI * 2 * 0.9);
      break;
  }
  return f;
}

/** Misure in pixel per un fotogramma `w`×`h`. */
export function shapeBox(l: ShapeLayer, w: number) {
  const width = l.size * w;
  return { width, height: width / shapeAspect(l) };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function parseShapeLayers(raw: unknown): ShapeLayer[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<string>([...SHAPES.map((s) => s.id), "emoji"]);
  const anims = new Set<string>(SHAPE_ANIMS.map((a) => a.id));
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.kind !== "string" || !kinds.has(o.kind)) return [];
    return [
      {
        id: o.id,
        kind: o.kind as ShapeKind,
        emoji: typeof o.emoji === "string" ? o.emoji.slice(0, 16) : "🔥",
        start: Math.max(0, num(o.start, 0)),
        dur: Math.max(MIN_SHAPE, num(o.dur, 3)),
        color: typeof o.color === "string" && HEX.test(o.color) ? o.color : "#ff5c5c",
        filled: o.filled !== false,
        x: clamp01(num(o.x, 0.5)),
        y: clamp01(num(o.y, 0.5)),
        size: Math.max(0.04, Math.min(1, num(o.size, 0.22))),
        rotation: Math.max(-180, Math.min(180, num(o.rotation, 0))),
        opacity: Math.max(0.1, Math.min(1, num(o.opacity, 1))),
        anim: anims.has(o.anim as string) ? (o.anim as ShapeAnimId) : "nessuna",
      },
    ];
  });
}

const paths = new Map<string, Path2D>();

/** Disegna le forme sul fotogramma esportato. */
export function drawShapeLayers(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, layers: ShapeLayer[]) {
  for (const l of layers) {
    const f = shapeFrame(l, t);
    if (!f || f.opacity <= 0 || f.scale <= 0) continue;
    const { width, height } = shapeBox(l, w);
    ctx.save();
    ctx.globalAlpha = f.opacity;
    ctx.translate(l.x * w + f.dx * w, l.y * h);
    ctx.rotate(((l.rotation + f.rotate) * Math.PI) / 180);
    ctx.scale(f.scale, f.scale);
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = width * 0.03;
    ctx.shadowOffsetY = width * 0.01;
    if (l.kind === "emoji") {
      ctx.font = `${width * 0.86}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(l.emoji, 0, width * 0.04);
    } else {
      const spec = shapeSpec(l.kind)!;
      const k = width / spec.vb[0];
      ctx.translate(-width / 2, -height / 2);
      ctx.scale(k, k);
      let p = paths.get(spec.path);
      if (!p) paths.set(spec.path, (p = new Path2D(spec.path)));
      if (isFilled(l)) {
        ctx.fillStyle = l.color;
        ctx.fill(p);
      } else {
        ctx.strokeStyle = l.color;
        ctx.lineWidth = STROKE;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke(p);
      }
    }
    ctx.restore();
  }
}

/** La forma va riempita? (Le forme solo-contorno o solo-piene ignorano la scelta.) */
export const isFilled = (l: ShapeLayer) => {
  const s = shapeSpec(l.kind);
  if (!s) return true;
  return s.fillable ? l.filled : s.filled;
};

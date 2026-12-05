/**
 * Overlay video (picture-in-picture): una clip del progetto sopra il montaggio principale.
 * Le stesse regole valgono per monitor dell'Editor, Player ed esportazione: posizione del centro in frazioni
 * del fotogramma, larghezza in frazioni della larghezza del fotogramma.
 */

export type OverlayShape = "rettangolo" | "arrotondato" | "cerchio";
export type OverlayAnimId = "nessuna" | "dissolvenza" | "zoom" | "scorre";

export type OverlayLayer = {
  id: string;
  clipId: string;
  /** Inizio nel reel, in secondi. */
  start: number;
  dur: number;
  /** Punto della clip sorgente da cui parte, in secondi. */
  from: number;
  x: number;
  y: number;
  /** Larghezza in frazioni della larghezza del fotogramma. */
  size: number;
  shape: OverlayShape;
  border: boolean;
  opacity: number;
  anim: OverlayAnimId;
};

export const OVERLAY_SHAPES: { id: OverlayShape; label: string }[] = [
  { id: "rettangolo", label: "Rettangolo" },
  { id: "arrotondato", label: "Arrotondato" },
  { id: "cerchio", label: "Cerchio" },
];

export const OVERLAY_ANIMS: { id: OverlayAnimId; label: string }[] = [
  { id: "nessuna", label: "Nessuna" },
  { id: "dissolvenza", label: "Dissolvenza" },
  { id: "zoom", label: "Zoom" },
  { id: "scorre", label: "Scorre" },
];

/** Posizioni rapide: angoli e centro, con un margine dal bordo. */
export const OVERLAY_PLACES: { label: string; at: (l: OverlayLayer) => { x: number; y: number } }[] = [
  { label: "Alto a sinistra", at: (l) => corner(l, -1, -1) },
  { label: "Alto a destra", at: (l) => corner(l, 1, -1) },
  { label: "Centro", at: () => ({ x: 0.5, y: 0.5 }) },
  { label: "Basso a sinistra", at: (l) => corner(l, -1, 1) },
  { label: "Basso a destra", at: (l) => corner(l, 1, 1) },
];

const MARGIN = 0.04;
/** Proporzioni del fotogramma su cui si ragiona (lo stesso riquadro 16:9 del monitor). */
const FRAME = 16 / 9;

function corner(l: OverlayLayer, sx: number, sy: number) {
  const w = l.size;
  const h = overlayHeight(l, FRAME);
  return { x: 0.5 + sx * (0.5 - MARGIN - w / 2), y: 0.5 + sy * (0.5 - MARGIN * FRAME - h / 2) };
}

/** Altezza dell'overlay in frazioni dell'altezza del fotogramma (`ratio` = larghezza/altezza del fotogramma). */
export function overlayHeight(l: Pick<OverlayLayer, "size" | "shape">, ratio: number) {
  const aspect = l.shape === "cerchio" ? 1 : 16 / 9;
  return (l.size * ratio) / aspect;
}

export const MIN_OVERLAY = 0.5;

export function newOverlay(clipId: string, start: number, total: number, clipSeconds: number): OverlayLayer {
  const dur = Math.max(MIN_OVERLAY, Math.min(5, clipSeconds, Math.max(MIN_OVERLAY, total - start)));
  const base: OverlayLayer = {
    id: `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    clipId,
    start: Math.max(0, Math.min(start, Math.max(0, total - dur))),
    dur,
    from: 0,
    x: 0.5,
    y: 0.5,
    size: 0.34,
    shape: "arrotondato",
    border: true,
    opacity: 1,
    anim: "zoom",
  };
  return { ...base, ...corner(base, 1, -1) };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (p: number) => 1 - (1 - p) ** 3;

export type OverlayFrame = { opacity: number; scale: number; dx: number };

/** Stato dell'overlay all'istante `t` del reel; null se non è in scena. */
export function overlayFrame(l: OverlayLayer, t: number): OverlayFrame | null {
  const local = t - l.start;
  if (local < 0 || local > l.dur) return null;
  const edge = Math.min(0.4, l.dur / 3);
  const pin = ease(clamp01(local / edge));
  const pout = ease(clamp01((l.dur - local) / edge));
  const f: OverlayFrame = { opacity: l.opacity, scale: 1, dx: 0 };
  if (l.anim === "dissolvenza") f.opacity *= Math.min(pin, pout);
  if (l.anim === "zoom") {
    f.opacity *= Math.min(pin, pout);
    f.scale = 0.5 + 0.5 * Math.min(pin, pout);
  }
  if (l.anim === "scorre") {
    // Entra ed esce dal lato più vicino.
    const side = l.x >= 0.5 ? 1 : -1;
    f.dx = side * (1 - pin + (1 - pout)) * (1 - Math.abs(l.x - 0.5) + l.size / 2);
  }
  return f;
}

/** Istante della sorgente da mostrare all'istante `t` del reel. */
export const overlaySource = (l: OverlayLayer, t: number) => l.from + Math.max(0, Math.min(l.dur, t - l.start));

/** Raggio degli angoli in pixel per un overlay largo `w`. */
export const overlayRadius = (l: OverlayLayer, w: number, h: number) =>
  l.shape === "cerchio" ? Math.min(w, h) / 2 : l.shape === "arrotondato" ? w * 0.06 : 0;

export function parseOverlays(raw: unknown): OverlayLayer[] {
  if (!Array.isArray(raw)) return [];
  const shapes = new Set(OVERLAY_SHAPES.map((s) => s.id));
  const anims = new Set(OVERLAY_ANIMS.map((a) => a.id));
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.clipId !== "string") return [];
    return [
      {
        id: o.id,
        clipId: o.clipId,
        start: Math.max(0, num(o.start, 0)),
        dur: Math.max(MIN_OVERLAY, num(o.dur, 3)),
        from: Math.max(0, num(o.from, 0)),
        x: clamp01(num(o.x, 0.5)),
        y: clamp01(num(o.y, 0.5)),
        size: Math.max(0.12, Math.min(1, num(o.size, 0.34))),
        shape: shapes.has(o.shape as OverlayShape) ? (o.shape as OverlayShape) : "arrotondato",
        border: o.border !== false,
        opacity: Math.max(0.1, Math.min(1, num(o.opacity, 1))),
        anim: anims.has(o.anim as OverlayAnimId) ? (o.anim as OverlayAnimId) : "nessuna",
      },
    ];
  });
}

/** Disegna un overlay sul fotogramma esportato (`img` già ritagliata alle proporzioni dell'overlay). */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  l: OverlayLayer,
  f: OverlayFrame,
  img: CanvasImageSource,
) {
  const w = l.size * W;
  const h = overlayHeight(l, W / H) * H;
  const r = overlayRadius(l, w, h);
  ctx.save();
  ctx.globalAlpha = f.opacity;
  ctx.translate(l.x * W + f.dx * W, l.y * H);
  ctx.scale(f.scale, f.scale);
  // Ombra morbida sotto il riquadro.
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.015;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  if (l.border) {
    ctx.lineWidth = Math.max(2, w * 0.012) * 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  }
  ctx.restore();
}

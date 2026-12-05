"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { haptic } from "@/lib/haptics";
import { isFilled, shapeBox, shapeFrame, shapeSpec, STROKE, type ShapeLayer } from "@/lib/shapes";

/** Disegno di una forma o di uno sticker, alla misura data. */
export function ShapeGlyph({ layer, width, height }: { layer: ShapeLayer; width: number; height: number }) {
  if (layer.kind === "emoji")
    return (
      <span
        className="flex size-full items-center justify-center leading-none"
        style={{
          fontSize: width * 0.86,
          fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif',
        }}
      >
        {layer.emoji}
      </span>
    );
  const spec = shapeSpec(layer.kind);
  if (!spec) return null;
  const filled = isFilled(layer);
  return (
    <svg
      viewBox={`0 0 ${spec.vb[0]} ${spec.vb[1]}`}
      width={width}
      height={height}
      className="block overflow-visible"
      aria-hidden
    >
      <path
        d={spec.path}
        fill={filled ? layer.color : "none"}
        stroke={filled ? "none" : layer.color}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Sticker e forme sopra il video, con le stesse misure dell'esportazione.
 * Con `onMove` la forma selezionata si sposta trascinandola.
 */
export function ShapeLayersView({
  layers,
  t,
  width,
  height,
  selectedId,
  onSelect,
  onMove,
}: {
  layers: ShapeLayer[];
  t: number;
  width: number;
  height: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}) {
  const drag = useRef<{ id: string; x0: number; y0: number; px: number; py: number } | null>(null);
  const centered = useRef<string | null>(null);
  if (!width || !height) return null;

  const down = (e: ReactPointerEvent, l: ShapeLayer) => {
    if (!onSelect) return;
    e.stopPropagation();
    onSelect(l.id);
    if (!onMove) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: l.id, x0: l.x, y0: l.y, px: e.clientX, py: e.clientY };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || !onMove) return;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    let x = clamp(d.x0 + (e.clientX - d.px) / width);
    const y = clamp(d.y0 + (e.clientY - d.py) / height);
    if (Math.abs(x - 0.5) * width < 8) {
      if (x !== 0.5 && centered.current !== d.id) haptic("snap");
      x = 0.5;
      centered.current = d.id;
    } else centered.current = null;
    onMove(d.id, x, y);
  };
  const up = () => (drag.current = null);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {layers.map((l) => {
        const f = shapeFrame(l, t);
        const selected = l.id === selectedId;
        if (!f && !selected) return null;
        const frame = f ?? { opacity: 0.35, scale: 1, dx: 0, rotate: 0 };
        const box = shapeBox(l, width);
        return (
          <div
            key={l.id}
            data-shape-layer={l.id}
            onPointerDown={(e) => down(e, l)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={`absolute ${onSelect ? "pointer-events-auto cursor-move touch-none" : ""} ${
              selected ? "outline-2 outline-offset-4 outline-white/80 outline-dashed" : ""
            }`}
            style={{
              left: `${l.x * 100}%`,
              top: `${l.y * 100}%`,
              width: box.width,
              height: box.height,
              opacity: frame.opacity,
              transform: `translate(-50%, -50%) translateX(${frame.dx * width}px) rotate(${l.rotation + frame.rotate}deg) scale(${Math.max(0, frame.scale)})`,
              filter: `drop-shadow(0 ${box.width * 0.01}px ${box.width * 0.015}px rgba(0,0,0,0.35))`,
            }}
          >
            <ShapeGlyph layer={l} width={box.width} height={box.height} />
          </div>
        );
      })}
    </div>
  );
}

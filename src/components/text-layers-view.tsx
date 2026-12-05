"use client";

import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { haptic } from "@/lib/haptics";
import { inkOn, textFrame, textMetrics, type TextLayer } from "@/lib/text-layers";

/** Riquadro con le proporzioni dell'esportazione, centrato nello spazio disponibile. */
export function fitBox(w: number, h: number, ratio = 16 / 9) {
  const bw = Math.min(w, h * ratio);
  const bh = bw / ratio;
  return { left: (w - bw) / 2, top: (h - bh) / 2, width: bw, height: bh };
}

/**
 * Livelli di testo sopra il video, con le stesse misure dell'esportazione.
 * Con `onMove` il testo selezionato si sposta trascinandolo.
 */
export function TextLayersView({
  layers,
  t,
  width,
  height,
  selectedId,
  onSelect,
  onMove,
}: {
  layers: TextLayer[];
  t: number;
  /** Area del fotogramma, in pixel. */
  width: number;
  height: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x0: number; y0: number; px: number; py: number } | null>(null);
  /** Testo già agganciato al centro (per scattare una volta sola). */
  const centered = useRef<string | null>(null);
  if (!width || !height) return null;

  const down = (e: ReactPointerEvent, l: TextLayer) => {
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
    const clamp = (v: number) => Math.max(0.02, Math.min(0.98, v));
    let x = clamp(d.x0 + (e.clientX - d.px) / width);
    const y = clamp(d.y0 + (e.clientY - d.py) / height);
    // Aggancio al centro orizzontale.
    if (Math.abs(x - 0.5) * width < 8) {
      if (x !== 0.5 && centered.current !== d.id) haptic("snap");
      x = 0.5;
      centered.current = d.id;
    } else centered.current = null;
    onMove(d.id, x, y);
  };
  const up = () => (drag.current = null);

  return (
    <div ref={box} className="pointer-events-none absolute inset-0 overflow-hidden">
      {layers.map((l) => {
        const f = textFrame(l, t);
        const selected = l.id === selectedId;
        if (!f && !selected) return null;
        const { spec, fontSize, lineHeight, padX, padY } = textMetrics(l, width, height);
        const frame = f ?? { opacity: 0.35, dx: 0, dy: 0, scale: 1, text: l.text };
        const style: CSSProperties = {
          left: `${l.x * 100}%`,
          top: `${l.y * 100}%`,
          transform: `translate(-50%, -50%) translate(${frame.dx * width}px, ${frame.dy * Math.min(width, height)}px) scale(${frame.scale})`,
          opacity: frame.opacity,
          fontSize,
          lineHeight: `${lineHeight}px`,
          fontWeight: spec.weight,
          letterSpacing: `${spec.spacing}em`,
          padding: `${padY}px ${padX}px`,
          borderRadius: fontSize * 0.25,
          color: spec.box === "colore" ? inkOn(l.color) : spec.glow ? "#ffffff" : l.color,
          background: spec.box === "scuro" ? "rgba(0,0,0,0.62)" : spec.box === "colore" ? l.color : undefined,
          textShadow: spec.glow
            ? `0 0 ${fontSize * 0.15}px ${l.color}, 0 0 ${fontSize * 0.5}px ${l.color}`
            : spec.box || spec.outline
              ? undefined
              : `0 ${fontSize * 0.05}px ${fontSize * 0.35}px rgba(0,0,0,0.55)`,
          WebkitTextStroke: spec.outline ? `${fontSize * 0.06}px ${l.color}` : undefined,
          ...(spec.outline ? { color: "transparent" } : {}),
        };
        return (
          <div
            key={l.id}
            data-text-layer={l.id}
            onPointerDown={(e) => down(e, l)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={`absolute text-center whitespace-pre ${onSelect ? "pointer-events-auto cursor-move touch-none select-none" : ""} ${
              selected ? "outline-2 outline-offset-4 outline-white/80 outline-dashed" : ""
            }`}
            style={style}
          >
            {frame.text || " "}
          </div>
        );
      })}
    </div>
  );
}

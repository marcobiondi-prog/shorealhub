"use client";

import { useRef, useState, type ReactNode } from "react";
import { IconTrash } from "@/components/icons";

const OPEN = 96;

/**
 * Riga che, trascinata a sinistra con il dito, scopre il pulsante Elimina.
 * Col mouse non fa nulla: su PC si elimina dalla barra delle azioni.
 */
export function SwipeToDelete({
  enabled,
  onDelete,
  className,
  children,
}: {
  enabled: boolean;
  onDelete: () => void;
  className?: string;
  children: ReactNode;
}) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; id: number; horizontal: boolean | null } | null>(null);

  if (!enabled) return <article className={`-mx-3 ${className}`}>{children}</article>;

  return (
    <div className={`relative -mx-3 shrink-0 rounded-xl ${x ? "overflow-hidden" : ""}`}>
      {x !== 0 && (
        <button
          type="button"
          onClick={() => {
            setX(0);
            onDelete();
          }}
          className="absolute inset-y-0 right-0 flex items-center justify-center gap-1.5 rounded-xl bg-accent-strong text-[0.875rem] font-semibold text-white"
          style={{ width: Math.max(OPEN, -x) }}
        >
          <IconTrash size={18} />
          Elimina
        </button>
      )}
      <article
        className={`${className} touch-pan-y ${x ? "bg-canvas" : ""} ${dragging ? "" : "transition-transform duration-200"}`}
        style={{ transform: x ? `translateX(${x}px)` : undefined }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          start.current = { x: e.clientX, y: e.clientY, base: x, id: e.pointerId, horizontal: null };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || s.id !== e.pointerId) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (s.horizontal === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            s.horizontal = Math.abs(dx) > Math.abs(dy);
            if (!s.horizontal) return (start.current = null);
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
          }
          setX(Math.min(0, Math.max(-OPEN * 1.6, s.base + dx)));
        }}
        onPointerUp={() => {
          if (!start.current) return;
          start.current = null;
          setDragging(false);
          setX((v) => (v < -OPEN / 2 ? -OPEN : 0));
        }}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
          setX(0);
        }}
        onClickCapture={(e) => {
          // Con la riga aperta, un tocco la richiude invece di attivare ciò che c'è sotto.
          if (x) {
            e.preventDefault();
            e.stopPropagation();
            setX(0);
          }
        }}
      >
        {children}
      </article>
    </div>
  );
}

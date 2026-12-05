"use client";

import { useEffect, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

/**
 * Maniglia orizzontale per cambiare l'altezza di un riquadro trascinandola, come tra monitor e timeline nei
 * programmi di montaggio. L'altezza va nella variabile CSS `--alto` dell'elemento (che la usa nella sua classe
 * di altezza) ed è ricordata in questo browser. Frecce su/giù da tastiera, doppio clic per tornare all'inizio.
 * Solo su schermi larghi: sul telefono non compare.
 */
export function ResizeHandle({
  target,
  storageKey,
  label,
  min = 200,
  reserve = 160,
}: {
  /** Elemento che porta la variabile; l'altezza si misura sul primo discendente che la usa (o su lui stesso). */
  target: RefObject<HTMLElement | null>;
  storageKey: string;
  label: string;
  min?: number;
  /** Spazio in pixel da lasciare sotto il riquadro quando è alla massima altezza. */
  reserve?: number;
}) {
  // Il riquadro che cambia altezza: quello che usa `--alto` nella sua classe.
  const sized = () => {
    const el = target.current;
    return el?.matches('[class*="--alto"]') ? el : (el?.querySelector<HTMLElement>('[class*="--alto"]') ?? el);
  };

  const setHeight = (h: number | null) => {
    const el = target.current;
    if (!el) return;
    if (h === null) {
      el.style.removeProperty("--alto");
      localStorage.removeItem(storageKey);
      return;
    }
    const v = Math.round(Math.max(min, Math.min(window.innerHeight - reserve, h)));
    el.style.setProperty("--alto", `${v}px`);
    localStorage.setItem(storageKey, String(v));
  };

  useEffect(() => {
    const saved = Number(localStorage.getItem(storageKey));
    if (saved > 0) target.current?.style.setProperty("--alto", `${saved}px`);
  }, [target, storageKey]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = target.current;
    if (!el || e.button !== 0) return;
    e.preventDefault();
    const y0 = e.clientY;
    const h0 = sized()?.getBoundingClientRect().height ?? 0;
    const move = (ev: PointerEvent) => setHeight(h0 + ev.clientY - y0);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.removeProperty("cursor");
    };
    document.body.style.cursor = "row-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={`${label}: trascina o usa le frecce, doppio clic per tornare all'altezza iniziale`}
      tabIndex={0}
      title="Trascina per cambiare l'altezza · doppio clic: altezza iniziale"
      onPointerDown={onPointerDown}
      onDoubleClick={() => setHeight(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const h = sized()?.getBoundingClientRect().height ?? 0;
        setHeight(h + (e.key === "ArrowDown" ? 24 : -24));
      }}
      className="group -my-2 flex h-4 cursor-row-resize touch-none items-center justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-accent max-lg:hidden"
    >
      <span className="h-1 w-12 rounded-full bg-white/15 transition-colors group-hover:bg-white/50 group-active:bg-accent" />
    </div>
  );
}

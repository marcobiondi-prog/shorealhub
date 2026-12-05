"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 2.5;

const clamp = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

type Anchor = { bx: number; by: number; vx: number; vy: number };

/**
 * Zoom della lavagna: pizzico con due dita, Ctrl + rotella (o pizzico sul trackpad) e pulsanti.
 * Il resto dell'app resta senza zoom: qui si ingrandisce solo il contenuto della lavagna.
 */
export function useBoardZoom(width: number, height: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  const anchor = useRef<Anchor | null>(null);
  const pinching = useRef(false);

  // Ingrandisce tenendo fermo sotto il punto (vx, vy) del riquadro lo stesso punto della lavagna.
  const zoomAt = useCallback((next: number, vx: number, vy: number) => {
    const el = scroller.current;
    if (!el) return;
    const s = scaleRef.current;
    const n = clamp(next);
    anchor.current = { bx: (el.scrollLeft + vx) / s, by: (el.scrollTop + vy) / s, vx, vy };
    scaleRef.current = n;
    setScale(n);
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    const a = anchor.current;
    if (!el || !a) return;
    anchor.current = null;
    el.scrollLeft = a.bx * scale - a.vx;
    el.scrollTop = a.by * scale - a.vy;
  }, [scale]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let start: { dist: number; scale: number; mx: number; my: number } | null = null;

    const metrics = (t: TouchList) => {
      const r = el.getBoundingClientRect();
      const [a, b] = [t[0], t[1]];
      return {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        mx: (a.clientX + b.clientX) / 2 - r.left,
        my: (a.clientY + b.clientY) / 2 - r.top,
      };
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const m = metrics(e.touches);
      start = { ...m, scale: scaleRef.current };
      pinching.current = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const m = metrics(e.touches);
      if (!start.dist) return;
      // Il punto della lavagna sotto le dita all'inizio segue il loro centro: si ingrandisce e si sposta insieme.
      const s = scaleRef.current;
      const bx = (el.scrollLeft + start.mx) / s;
      const by = (el.scrollTop + start.my) / s;
      const n = clamp((start.scale * m.dist) / start.dist);
      anchor.current = { bx, by, vx: m.mx, vy: m.my };
      start.mx = m.mx;
      start.my = m.my;
      if (n === s) {
        el.scrollLeft = bx * s - m.mx;
        el.scrollTop = by * s - m.my;
        anchor.current = null;
        return;
      }
      scaleRef.current = n;
      setScale(n);
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        start = null;
        // Lascia finire il gesto prima di riattivare tocchi e trascinamenti.
        setTimeout(() => (pinching.current = false), 50);
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(scaleRef.current * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.removeEventListener("wheel", onWheel);
    };
  }, [zoomAt]);

  const step = useCallback(
    (factor: number) => {
      const el = scroller.current;
      if (!el) return;
      zoomAt(scaleRef.current * factor, el.clientWidth / 2, el.clientHeight / 2);
    },
    [zoomAt],
  );

  const sizer: CSSProperties = { width: width * scale, height: height * scale };
  const content: CSSProperties = { width, height, transform: `scale(${scale})`, transformOrigin: "0 0" };

  return {
    scroller,
    scale,
    sizer,
    content,
    /** Vero durante un pizzico: i tocchi non aggiungono note né le spostano. */
    isPinching: () => pinching.current,
    zoomIn: () => step(1.25),
    zoomOut: () => step(0.8),
    reset: () => step(1 / scaleRef.current),
  };
}

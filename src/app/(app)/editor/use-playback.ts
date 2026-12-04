"use client";

import { useEffect, useRef, useState } from "react";
import type { ReelItem } from "@/lib/reel-store";
import { reelTimes, type Transition } from "@/lib/transitions";

export const FPS = 30;

/** Tempi del reel: inizio di ogni segmento, durata totale e punti di montaggio. */
export function useReelTimes(reel: ReelItem[], transitions: Record<string, Transition>) {
  const times = reelTimes(
    reel.map((c) => c.seconds),
    reel.map((c) => transitions[c.id] ?? "taglio"),
  );
  const edits = [0, ...reel.map((c, i) => times.starts[i] + c.seconds)];
  return { ...times, edits };
}

/** Indice del segmento visibile all'istante `t` (l'ultimo iniziato). */
export function indexAt(starts: number[], t: number) {
  let k = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= t + 1e-6) k = i;
  return k;
}

/**
 * Orologio del montaggio: posizione del cursore e riproduzione a velocità variabile (anche all'indietro),
 * come i tasti J, K e L dei programmi di montaggio.
 */
export function usePlayback(total: number) {
  const [t, setTState] = useState(0);
  /** 0 = fermo; 1, 2, 4 avanti; -1, -2, -4 indietro. */
  const [rate, setRate] = useState(0);
  const pos = useRef(0);
  const setT = (x: number) => {
    pos.current = x;
    setTState(x);
  };

  useEffect(() => {
    if (rate === 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = pos.current + ((now - last) / 1000) * rate;
      last = now;
      if (next >= total || next <= 0) {
        pos.current = Math.min(Math.max(0, next), total);
        setTState(pos.current);
        setRate(0);
        return;
      }
      pos.current = next;
      setTState(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rate, total]);

  const clamped = Math.min(Math.max(0, t), total);
  return {
    t: clamped,
    rate,
    playing: rate !== 0,
    seek: (x: number) => setT(Math.min(Math.max(0, x), total)),
    setRate,
    toggle: () => {
      if (rate !== 0) return setRate(0);
      if (clamped >= total - 1e-3) setT(0);
      setRate(1);
    },
    /** L: avanti, ogni pressione raddoppia (fino a 4×). */
    forward: () => setRate((r) => (r <= 0 ? 1 : Math.min(4, r * 2))),
    /** J: indietro, ogni pressione raddoppia. */
    backward: () => setRate((r) => (r >= 0 ? -1 : Math.max(-4, r * 2))),
  };
}

/** Tempo con fotogrammi, come nei programmi di montaggio: mm:ss:ff. */
export function timecode(seconds: number) {
  const total = Math.max(0, Math.round(seconds * FPS));
  const f = total % FPS;
  const s = Math.floor(total / FPS) % 60;
  const m = Math.floor(total / FPS / 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}:${String(f).padStart(2, "0")}`;
}

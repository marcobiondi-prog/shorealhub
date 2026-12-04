"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clips, type Clip } from "./data";

export type ReelLength = 30 | 60 | 90;

type ReelState = {
  /** Id delle clip escluse dall'utente. */
  excluded: string[];
  length: ReelLength;
  /** Ordine delle clip nel reel generato. */
  order: string[];
  version: number;
};

type ReelContext = ReelState & {
  allClips: Clip[];
  selected: Clip[];
  reel: Clip[];
  toggleClip: (id: string) => void;
  setLength: (l: ReelLength) => void;
  generate: () => void;
  removeFromReel: (id: string) => void;
  moveInReel: (id: string, dir: -1 | 1) => void;
};

const STORAGE_KEY = "reelhub.reel.v1";

const initial: ReelState = {
  excluded: ["c7", "c8"],
  length: 60,
  order: ["c1", "c2", "c3", "c5", "c6", "c4"],
  version: 3,
};

const Ctx = createContext<ReelContext | null>(null);

/** Sceglie le clip migliori finché la durata non supera quella richiesta. */
export function pickClips(pool: Clip[], length: number): string[] {
  const sorted = [...pool].sort((a, b) => b.score - a.score);
  const out: string[] = [];
  let total = 0;
  for (const c of sorted) {
    if (total >= length) break;
    out.push(c.id);
    total += c.seconds;
  }
  return out;
}

export function ReelProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ReelState>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
      if (raw) setState({ ...initial, ...JSON.parse(raw) });
    } catch {
      /* stato salvato non valido: si riparte dai valori iniziali */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, loaded]);

  const value = useMemo<ReelContext>(() => {
    const byId = new Map(clips.map((c) => [c.id, c]));
    const selected = clips.filter((c) => !state.excluded.includes(c.id));
    const reel = state.order.map((id) => byId.get(id)).filter((c): c is Clip => !!c);
    return {
      ...state,
      allClips: clips,
      selected,
      reel,
      toggleClip: (id) =>
        setState((s) => ({
          ...s,
          excluded: s.excluded.includes(id) ? s.excluded.filter((x) => x !== id) : [...s.excluded, id],
        })),
      setLength: (length) => setState((s) => ({ ...s, length })),
      generate: () =>
        setState((s) => ({
          ...s,
          order: pickClips(clips.filter((c) => !s.excluded.includes(c.id)), s.length),
          version: s.version + 1,
        })),
      removeFromReel: (id) => setState((s) => ({ ...s, order: s.order.filter((x) => x !== id) })),
      moveInReel: (id, dir) =>
        setState((s) => {
          const i = s.order.indexOf(id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= s.order.length) return s;
          const order = [...s.order];
          [order[i], order[j]] = [order[j], order[i]];
          return { ...s, order };
        }),
    };
  }, [state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useReel va usato dentro <ReelProvider>");
  return ctx;
}

export const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

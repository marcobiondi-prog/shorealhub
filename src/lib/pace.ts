"use client";

import { useSyncExternalStore } from "react";
import type { Pace } from "./autoreel";

const KEY = "reelhub.pace";
const listeners = new Set<() => void>();
const read = (): Pace => {
  const v = Number(localStorage.getItem(KEY));
  return v === -1 || v === 1 ? v : 0;
};

/** Ritmo di montaggio scelto per lo showreel automatico, ricordato su questo dispositivo. */
export function usePace() {
  const pace = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => 0 as Pace,
  );
  const setPace = (p: Pace) => {
    localStorage.setItem(KEY, String(p));
    listeners.forEach((l) => l());
  };
  return [pace, setPace] as const;
}

/** Seme nuovo per «Rigenera»: ogni volta un montaggio diverso. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31) + 1;

const AI_KEY = "reelhub.ai";
const aiListeners = new Set<() => void>();

/** Analisi avanzata (AI) attiva su questo dispositivo: il modello si scarica solo se attiva. */
export function useAiEnabled() {
  const on = useSyncExternalStore(
    (l) => {
      aiListeners.add(l);
      return () => aiListeners.delete(l);
    },
    () => localStorage.getItem(AI_KEY) === "1",
    () => false,
  );
  const setOn = (v: boolean) => {
    localStorage.setItem(AI_KEY, v ? "1" : "0");
    aiListeners.forEach((l) => l());
  };
  return [on, setOn] as const;
}

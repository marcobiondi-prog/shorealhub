"use client";

import { useSyncExternalStore } from "react";
import type { AspectId } from "./export";

/** Formati del reel: si scelgono in Esporta o nel Player e valgono per entrambi. */
export const FORMATS: { id: AspectId; label: string; hint: string; ratio: number; w: number; h: number }[] = [
  { id: "16:9", label: "Orizzontale", hint: "16:9 · portfolio", ratio: 16 / 9, w: 56, h: 32 },
  { id: "9:16", label: "Verticale", hint: "9:16 · Reels, TikTok", ratio: 9 / 16, w: 22, h: 40 },
  { id: "1:1", label: "Quadrato", hint: "1:1 · feed", ratio: 1, w: 36, h: 36 },
  { id: "2.39:1", label: "Cinema", hint: "2.39:1 · festival", ratio: 2.39, w: 60, h: 25 },
];

const DEFAULT: AspectId = "16:9";
const key = (project: string | null | undefined) => `reelhub.format.${project ?? "demo"}`;
const listeners = new Set<() => void>();

/** Formato scelto, letto fuori da un componente (per esempio al salvataggio nella cronologia). */
export function readFormat(project: string | null | undefined): AspectId {
  if (typeof window === "undefined") return DEFAULT;
  const v = localStorage.getItem(key(project));
  return FORMATS.some((f) => f.id === v) ? (v as AspectId) : DEFAULT;
}

/** Formato scelto per il progetto, ricordato su questo dispositivo. */
export function useReelFormat(project: string | null | undefined) {
  const format = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      window.addEventListener("storage", l);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", l);
      };
    },
    () => readFormat(project),
    () => DEFAULT,
  );
  const setFormat = (f: AspectId) => {
    localStorage.setItem(key(project), f);
    listeners.forEach((l) => l());
  };
  return [format, setFormat] as const;
}

export const formatInfo = (id: AspectId) => FORMATS.find((f) => f.id === id) ?? FORMATS[0];

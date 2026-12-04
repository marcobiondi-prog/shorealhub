"use client";

import { useSyncExternalStore } from "react";

/** Evento non standard di Chrome/Edge/Android per proporre l'installazione. */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

let started = false;
/** Registra il service worker e ascolta gli eventi di installazione. Si chiama una volta, all'avvio. */
export function startPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
  // Nell'app installata (Android) blocca lo schermo in verticale; nel browser non è consentito e si ignora.
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  if (standalone()) orientation?.lock?.("portrait").catch(() => {});
  if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }
}

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);

type State = "installed" | "prompt" | "ios" | "none";
const snapshot = (): State => {
  if (installed || standalone()) return "installed";
  if (deferred) return "prompt";
  if (isIos()) return "ios";
  return "none";
};

/** Stato dell'installazione della web app e funzione per avviarla. */
export function useInstall() {
  const state = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    snapshot,
    () => "none" as State,
  );
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
    notify();
  };
  return { state, install };
}

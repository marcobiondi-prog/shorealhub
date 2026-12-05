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
  keepPortrait();
  // Safari su iPhone ignora "user-scalable=no": lo zoom con due dita si blocca qui.
  for (const type of ["gesturestart", "gesturechange"])
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  // Nell'app installata (Android) blocca lo schermo in verticale; nel browser non è consentito e si ignora.
  if (standalone()) (screen.orientation as Lockable | undefined)?.lock?.("portrait").catch(() => {});
  if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }
}

/**
 * Telefono in orizzontale: i browser non permettono di bloccare la rotazione, quindi la pagina viene
 * ruotata in senso opposto (vedi globals.css) e resta verticale rispetto al telefono.
 */
let applyPortrait = () => {};
/** Rotazione libera finché `free` è attivo (schermo intero del Player); poi si torna al verticale. */
let free = false;

type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };

/**
 * Schermo intero del reel: la pagina smette di raddrizzarsi e, dove il browser lo consente (Android in
 * schermo intero), lo schermo ruota nel verso del formato. `orientation` null: ritorno al verticale.
 */
export function freeRotation(orientation: "landscape" | "portrait" | null) {
  if (typeof window === "undefined") return;
  free = orientation !== null;
  const o = screen.orientation as Lockable | undefined;
  if (orientation) o?.lock?.(orientation).catch(() => {});
  else {
    try {
      o?.unlock?.();
    } catch {
      /* non bloccato */
    }
    if (standalone()) o?.lock?.("portrait").catch(() => {});
  }
  applyPortrait();
}

function keepPortrait() {
  const landscapePhone = window.matchMedia("(orientation: landscape) and (max-height: 500px) and (pointer: coarse)");
  const apply = () => {
    const root = document.documentElement;
    const on = landscapePhone.matches && !free;
    root.classList.toggle("force-portrait", on);
    if (!on) return root.removeAttribute("data-rot");
    const type = screen.orientation?.type ?? "";
    const angle = screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 90;
    // landscape-primary (telefono ruotato a sinistra): si ruota la pagina in senso antiorario.
    const ccw = type ? type === "landscape-primary" : angle === 90;
    root.dataset.rot = ccw ? "ccw" : "cw";
  };
  applyPortrait = apply;
  apply();
  landscapePhone.addEventListener("change", apply);
  screen.orientation?.addEventListener?.("change", apply);
  window.addEventListener("orientationchange", apply);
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

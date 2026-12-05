"use client";

/**
 * App installata su Android: le pagine fuori dall'app (come quelle di Google) si aprirebbero in una scheda
 * con la barra del colore fisso dell'app. Aperte nel vero Chrome, la barra segue il tema di Google
 * (nera o bianca) in automatico. Poi si torna all'app, che si aggiorna da sola.
 */
export function isInstalledAndroid() {
  if (typeof window === "undefined") return false;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches;
  return standalone && /Android/i.test(navigator.userAgent);
}

/** Apre l'indirizzo in Chrome (se manca, nel browser predefinito). */
export function openInChrome(url: string) {
  const u = new URL(url, window.location.href);
  const fallback = encodeURIComponent(u.toString());
  window.location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}

/** Richiama `cb` quando l'utente torna sull'app (scheda in primo piano). */
export function onReturn(cb: () => void) {
  const onVisible = () => document.visibilityState === "visible" && cb();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", cb);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", cb);
  };
}

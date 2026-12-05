"use client";

/** Nero delle pagine di accesso di Google (tema scuro). */
export const GOOGLE_DARK = "#131314";

/**
 * Colore della barra del browser (meta theme-color). Il telefono lo usa anche per la barra della pagina
 * esterna che si apre dall'app installata (per esempio l'accesso con Google).
 * Restituisce la funzione che rimette il colore di prima.
 */
export function setThemeColor(color: string) {
  const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  if (metas.length === 0) {
    const m = document.createElement("meta");
    m.name = "theme-color";
    document.head.appendChild(m);
    metas.push(m);
  }
  const before = metas.map((m) => m.content);
  metas.forEach((m) => (m.content = color));
  return () => metas.forEach((m, i) => (m.content = before[i] ?? ""));
}

/** Barra nera come Google mentre si va alla sua pagina; il colore dell'app torna al rientro. */
export function darkBarForGoogle() {
  const restore = setThemeColor(GOOGLE_DARK);
  const back = () => {
    if (document.visibilityState !== "visible") return;
    restore();
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("pageshow", back);
  };
  // Al ritorno sulla pagina (scheda di Google chiusa, o pagina ripresa dalla cache) torna il colore dell'app.
  window.setTimeout(() => {
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
  }, 300);
  return restore;
}

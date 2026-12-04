"use client";

import { useEffect } from "react";

export function RetryButton() {
  // Torna alla pagina precedente appena la connessione ritorna.
  useEffect(() => {
    const back = () => location.reload();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  return (
    <button
      type="button"
      onClick={() => location.reload()}
      className="bg-primary min-h-11 rounded-lg border border-accent-strong px-5 text-sm font-medium text-white"
    >
      Riprova
    </button>
  );
}

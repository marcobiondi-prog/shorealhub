"use client";

import { useEffect, useState } from "react";
import { useOffline } from "next/offline";
import { startPwa, useInstall } from "@/lib/pwa";

/** Avvia il service worker. Va messo una volta nel layout principale. */
export function PwaStart() {
  useEffect(() => startPwa(), []);
  return null;
}

/** Pulsante "Installa l'app": su Android/Chrome apre la richiesta di sistema, su iPhone spiega come fare. */
export function InstallApp({ className = "", children }: { className?: string; children?: React.ReactNode }) {
  const { state, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (state === "installed" || state === "none") return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (state === "prompt" ? void install() : setHelp((h) => !h))}
        className={className}
      >
        {children ?? "Installa l'app"}
      </button>
      {help && (
        <p className="px-6 pb-2 text-[0.8125rem] text-nav-muted">
          Su iPhone: tocca Condividi (il quadrato con la freccia) in Safari, poi &quot;Aggiungi alla schermata
          Home&quot;.
        </p>
      )}
    </>
  );
}

/** Avviso in alto quando manca la rete: le navigazioni ripartono da sole al ritorno della connessione. */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-40 bg-[#5a3d12] px-4 py-2 text-center text-[0.8125rem] font-medium text-[#ffe2b0]"
    >
      Sei offline: quando torna la connessione Reelhub riprende da solo.
    </div>
  );
}

import type { Metadata } from "next";
import { LogoMark } from "@/components/logo";
import { RetryButton } from "./retry";

export const metadata: Metadata = { title: "Offline" };

/** Mostrata dal service worker quando manca la connessione. */
export default function Offline() {
  return (
    <main className="bg-nav flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center text-nav-text">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-[#0047ab] text-white">
        <LogoMark size={3} />
      </span>
      <h1 className="text-2xl font-bold text-white">Sei offline</h1>
      <p className="max-w-sm text-[0.9375rem]">
        Reelhub ha bisogno della connessione per caricare i tuoi reel e la community. Appena torna la rete puoi
        riprendere da dove eri.
      </p>
      <RetryButton />
    </main>
  );
}

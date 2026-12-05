import type { Metadata } from "next";
import Link from "next/link";
import { IconPlay } from "@/components/icons";

export const metadata: Metadata = { title: "Fatto" };

/** Fine dell'accesso aperto in Chrome dall'app installata: si torna all'app. */
export default function Fatto() {
  return (
    <main className="bg-nav flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center text-nav-text">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-[#f4f6fa] text-navy-900">
        <IconPlay size={20} />
      </span>
      <h1 className="text-2xl font-bold text-white">Accesso fatto</h1>
      <p className="max-w-sm text-[15px]">
        Torna all&apos;app Reelhub: si aggiorna da sola. Puoi chiudere questa scheda.
      </p>
      <Link href="/" className="text-sm text-nav-muted underline">
        Oppure continua qui nel browser
      </Link>
    </main>
  );
}

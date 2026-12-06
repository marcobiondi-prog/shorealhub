import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "./logo";

export const LEGAL_UPDATED = "5 dicembre 2026";

/** Pagina pubblica di testo (privacy, termini): leggibile anche senza accedere. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="bg-nav">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-6 py-5 text-white">
          <span className="flex size-[1.875rem] items-center justify-center rounded-[0.5rem] bg-[#f4f6fa] text-navy-900">
            <LogoMark size={1.625} />
          </span>
          <Link href="/login" className="text-base font-bold">
            Reelhub
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-5 px-6 py-10 text-[0.9375rem] leading-relaxed text-ink [&_a]:text-accent [&_a]:underline [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted [&_li]:text-muted">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <span className="text-sm text-faint">Ultimo aggiornamento: {LEGAL_UPDATED}</span>
        </div>
        {children}
        <nav className="mt-8 flex gap-4 border-t border-line pt-5 text-sm">
          <Link href="/privacy">Privacy</Link>
          <Link href="/termini">Termini di servizio</Link>
          <Link href="/login">Accedi a Reelhub</Link>
        </nav>
      </main>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { IconCheck } from "@/components/icons";
import { Button } from "@/components/ui";
import { plans } from "@/lib/data";
import { planLabel, useMe } from "@/lib/me";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function Pricing() {
  const [yearly, setYearly] = useState(true);
  const { me } = useMe();
  // I pagamenti non sono collegati: i piani li assegna un amministratore.
  const live = isSupabaseConfigured;
  const current = me?.plan ?? "free";

  return (
    <>
      <header className="flex flex-col items-center gap-2 text-center qhd:w-full qhd:flex-row qhd:items-end qhd:justify-between qhd:gap-8 qhd:border-b qhd:border-line qhd:pb-6 qhd:text-left">
        <div className="flex flex-col items-center gap-2 qhd:items-start">
          <h1 className="text-[2.125rem] font-bold tracking-tight qhd:text-4xl">Scegli il piano adatto al tuo lavoro</h1>
          <p className="text-base text-muted">Per studenti, freelance e studi creativi. Disdici quando vuoi.</p>
        </div>
        <div className="flex flex-col items-center gap-2 qhd:items-end qhd:gap-3">
          {live && (
            <p className="mt-2 max-w-xl rounded-lg border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-ink-soft qhd:mt-0 qhd:max-w-none">
              Sei sul {planLabel(me?.plan ?? null)}. Per cambiare piano scrivi all&apos;amministratore di Reelhub: i
              pagamenti online arriveranno più avanti.
              {me?.isAdmin && (
                <>
                  {" · "}
                  <Link href="/admin" className="hidden font-semibold text-accent-soft underline qhd:inline">
                    Gestisci i piani degli utenti
                  </Link>
                </>
              )}
            </p>
          )}
          {live && me?.isAdmin && (
            <Link href="/admin" className="text-sm font-semibold text-accent-soft underline qhd:hidden">
              Gestisci i piani degli utenti
            </Link>
          )}
          <div
            role="group"
            aria-label="Fatturazione"
            className="mt-4 flex overflow-hidden rounded-[0.5625rem] border border-line-strong qhd:mt-0"
          >
            {[
              { v: false, label: "Mensile" },
              { v: true, label: "Annuale" },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={yearly === o.v}
                onClick={() => setYearly(o.v)}
                className={`inline-flex min-h-[2.375rem] items-center gap-3 px-4 text-sm font-medium qhd:min-h-10 qhd:px-5 ${
                  yearly === o.v ? "bg-primary text-white" : "bg-bar text-muted"
                }`}
              >
                {o.label}
                {o.v && <span className="text-[#9cb8ff]">−20%</span>}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="grid w-full max-w-[75rem] grid-cols-[repeat(auto-fit,minmax(14.375rem,1fr))] items-start gap-4.5 qhd:flex-1 qhd:max-w-none qhd:grid-cols-4 qhd:items-stretch qhd:gap-6">
        {plans.map((p) => (
          <section
            key={p.id}
            className={`flex flex-col gap-4.5 rounded-xl bg-card px-6 py-6.5 qhd:gap-6 qhd:rounded-2xl qhd:p-8 ${
              p.featured ? "border-2 border-accent shadow-[0_0_0_4px_rgb(111_151_238/0.12)]" : "border border-line"
            }`}
          >
            <div className="flex min-h-8 items-center justify-between gap-2.5">
              <h2 className="text-lg font-semibold qhd:text-xl">{p.name}</h2>
              {p.featured && (
                <span className="rounded-md border border-accent-soft/60 bg-[#4664aa]/25 px-2.5 py-1 text-[0.8125rem] font-medium">
                  Consigliato
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[2.5rem] font-bold tracking-tight qhd:text-5xl">€{yearly ? p.yearly : p.monthly}</span>
              <span className="text-[0.9375rem] text-faint">/mese</span>
            </div>
            <p className="min-h-[2.8125rem] text-[0.9375rem] leading-normal text-muted qhd:text-base">{p.description}</p>
            <Button
              variant={p.featured ? "primary" : "secondary"}
              className="text-[0.9375rem] qhd:min-h-12"
              disabled={live}
              title={live ? "Il piano lo assegna l'amministratore" : undefined}
            >
              {live ? (current === p.id ? "Il tuo piano" : "Su richiesta") : p.cta}
            </Button>
            <hr className="border-line" />
            <ul className="flex flex-col gap-3 text-[0.9375rem] text-ink-soft qhd:gap-3.5 qhd:text-base">
              {p.features.map((f) => (
                <li key={f} className="flex items-center gap-3">
                  <IconCheck size={16} className="shrink-0 text-success" strokeWidth={2.2} />
                  {f}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

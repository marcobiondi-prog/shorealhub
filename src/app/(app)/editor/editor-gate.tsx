"use client";

import type { ReactNode } from "react";
import { ButtonLink, Card, PageTitle } from "@/components/ui";
import { useMe } from "@/lib/me";
import { PLAN_NAMES, limitsOf, planOf } from "@/lib/plans";

/** L'Editor è incluso nei piani Pro e Studio; gli altri vedono come sbloccarlo. */
export function EditorGate({ children }: { children: ReactNode }) {
  const { me, status } = useMe();
  if (status === "loading") return <main className="px-8 py-7 text-sm text-muted max-md:px-4">Caricamento…</main>;
  if (!me || limitsOf(me.plan).editor) return <>{children}</>;
  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow="Montaggio" title="Editor" />
      <Card className="flex max-w-xl flex-col gap-3 p-6">
        <h2 className="text-lg font-semibold">L&apos;Editor è incluso nei piani Pro e Studio</h2>
        <p className="text-[0.9375rem] text-muted">
          Sei sul piano {PLAN_NAMES[planOf(me.plan)]}: puoi creare il reel automaticamente con il Generatore ed
          esportarlo. Con Pro o Studio lo rifinisci a mano nella timeline: tagli, transizioni, titoli e musica.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink href="/abbonamento" variant="primary">
            Vedi i piani
          </ButtonLink>
          <ButtonLink href="/generatore">Vai al Generatore</ButtonLink>
        </div>
      </Card>
    </main>
  );
}

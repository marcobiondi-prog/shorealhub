import type { Metadata } from "next";
import Link from "next/link";
import { Card, ButtonLink, Topbar } from "@/components/ui";
import { IconChat, IconScissors, IconSparkle, IconTrophy } from "@/components/icons";
import { clips, thumb } from "@/lib/data";

export const metadata: Metadata = { title: "Panoramica" };

const shortcuts = [
  { href: "/generatore", label: "Genera un reel", text: "Carica le clip e lascia scegliere l'AI.", icon: IconSparkle },
  { href: "/editor", label: "Ritocca nell'Editor", text: "Riordina, taglia, cambia musica e titoli.", icon: IconScissors },
  { href: "/classifica", label: "Guarda la classifica", text: "I reel più votati della settimana.", icon: IconTrophy },
  { href: "/discussioni", label: "Chiedi un parere", text: "Pubblica in #feedback-showreel.", icon: IconChat },
];

export default function Panoramica() {
  return (
    <>
      <Topbar crumb="Panoramica" />
      <main className="flex flex-col gap-8 px-8 py-8 max-md:px-4">
        <section className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-line bg-card p-8">
          <div className="flex max-w-xl flex-col gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Genera il tuo showreel</h1>
            <p className="text-base leading-relaxed text-muted">
              Hai {clips.length} clip nel progetto <strong className="text-ink">Showreel 2026</strong>. L&apos;ultima
              versione dura 1:00 ed è pronta da rivedere.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink href="/player">Rivedi la versione 3</ButtonLink>
            <ButtonLink href="/generatore" variant="primary">
              <IconSparkle size={16} /> Apri il Generatore
            </ButtonLink>
          </div>
        </section>
        <section aria-label="Scorciatoie" className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          {shortcuts.map((s) => (
            <Link key={s.href} href={s.href} className="group">
              <Card className="flex h-full flex-col gap-3 p-5 transition group-hover:border-line-strong">
                <s.icon size={22} />
                <span className="text-base font-semibold">{s.label}</span>
                <span className="text-sm text-muted">{s.text}</span>
              </Card>
            </Link>
          ))}
        </section>
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Clip recenti</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3.5">
            {clips.slice(0, 6).map((c) => (
              <div key={c.id} className="flex flex-col gap-2">
                <div className="h-24 rounded-lg" style={{ background: thumb(c) }} />
                <span className="text-sm font-medium">{c.name}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

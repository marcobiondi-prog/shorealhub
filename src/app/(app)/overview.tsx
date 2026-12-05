"use client";

import Link from "next/link";
import { ButtonLink, Card } from "@/components/ui";
import { IconChat, IconScissors, IconSparkle, IconTrophy } from "@/components/icons";
import { thumb } from "@/lib/data";
import { useMe } from "@/lib/me";
import { formatTime, useReel } from "@/lib/reel-store";
import { reelTimes } from "@/lib/transitions";

const shortcuts = [
  { href: "/generatore", label: "Genera un reel", text: "Carica le clip e lascia scegliere l'AI.", icon: IconSparkle },
  {
    href: "/editor",
    label: "Ritocca nell'Editor",
    text: "Riordina, transizioni, titoli e musica.",
    icon: IconScissors,
  },
  { href: "/classifica", label: "Guarda la classifica", text: "I reel più votati della settimana.", icon: IconTrophy },
  { href: "/discussioni", label: "Chiedi un parere", text: "Pubblica in #feedback-showreel.", icon: IconChat },
];

export function Overview() {
  const { me } = useMe();
  const { allClips, reel, version, projectName, transitions, loading } = useReel();
  const total = Math.round(
    reelTimes(
      reel.map((c) => c.seconds),
      reel.map((c) => transitions[c.id] ?? "taglio"),
    ).total,
  );
  const recent = [...allClips].reverse().slice(0, 6);
  const firstName = me?.name.split(" ")[0];

  let summary: string;
  if (loading) summary = "Caricamento del progetto…";
  else if (allClips.length === 0)
    summary = "Non hai ancora caricato clip. Parti dal Generatore: bastano pochi file video.";
  else if (reel.length === 0)
    summary = `Hai ${allClips.length} clip nel progetto ${projectName}. Genera il primo reel per vederlo nel Player.`;
  else
    summary = `Hai ${allClips.length} clip nel progetto ${projectName}. La versione ${version} dura ${formatTime(total)} ed è pronta da rivedere.`;

  return (
    <main className="flex flex-col gap-8 px-8 py-8 max-md:px-4">
      <section className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-line bg-card p-8">
        <div className="flex max-w-xl flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight">
            {firstName ? `Ciao ${firstName}, genera il tuo showreel` : "Genera il tuo showreel"}
          </h1>
          <p className="text-base leading-relaxed text-muted">{summary}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {reel.length > 0 && <ButtonLink href="/player">Rivedi la versione {version}</ButtonLink>}
          <ButtonLink href="/generatore" variant="primary">
            <IconSparkle size={16} /> Apri il Generatore
          </ButtonLink>
        </div>
      </section>
      <section aria-label="Scorciatoie" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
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
      {recent.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Clip recenti</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))] gap-3.5">
            {recent.map((c) => (
              <Link key={c.id} href="/generatore" className="flex flex-col gap-2">
                <div className="h-24 rounded-lg bg-cover bg-center" style={{ background: thumb(c) }} />
                <span className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-faint">{c.score}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

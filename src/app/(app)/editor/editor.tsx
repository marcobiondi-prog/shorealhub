"use client";

import { useState } from "react";
import { Button, ButtonLink, Card, PageTitle, Segmented } from "@/components/ui";
import { IconArrowLeft, IconArrowRight, IconTrash } from "@/components/icons";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";
import { reelTimes, TRANSITIONS, type Transition } from "@/lib/transitions";

export function Editor() {
  const { reel, version, removeFromReel, moveInReel, projectName, transitions, setTransition } = useReel();
  const [selId, setSelId] = useState<string | null>(null);

  const sel = reel.find((c) => c.id === selId) ?? reel[0];
  const times = reelTimes(
    reel.map((c) => c.seconds),
    reel.map((c) => transitions[c.id] ?? "taglio"),
  );
  const total = Math.round(times.total);
  const selIndex = sel ? reel.indexOf(sel) : -1;
  const start = Math.round(times.starts[selIndex] ?? 0);
  const isLast = selIndex === reel.length - 1;
  const ticks = Array.from({ length: 7 }, (_, i) => formatTime(Math.round((total * i) / 6)));

  return (
    <main className="flex flex-1 flex-col gap-4 px-6 py-5 max-md:px-4">
      <PageTitle eyebrow={`${projectName} · v${version} · salvato`} title="Editor">
        <ButtonLink href="/player">Anteprima</ButtonLink>
        <ButtonLink href="/esporta" variant="primary">
          Esporta
        </ButtonLink>
      </PageTitle>

      {sel ? (
        <>
          <div className="flex flex-1 flex-wrap gap-4">
            <div
              className="relative min-h-[360px] min-w-0 flex-[999_1_560px] overflow-hidden rounded-2xl"
              style={{ background: thumb(sel) }}
            >
              <span className="absolute bottom-12 left-1/2 -translate-x-1/2 text-3xl font-extrabold tracking-wide whitespace-nowrap drop-shadow-lg">
                GIULIA RINALDI
              </span>
              <span className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[13px] font-semibold tracking-[0.14em] whitespace-nowrap">
                VIDEOMAKER · MILANO
              </span>
              <span className="absolute top-3.5 left-4 rounded-md bg-black/55 px-2 py-1 text-xs font-bold tabular-nums">
                {formatTime(start)}
              </span>
            </div>

            <Card className="flex min-w-0 max-w-[320px] flex-[1_1_280px] flex-col gap-4 p-5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold tracking-[0.08em] text-faint uppercase">Clip selezionata</span>
                <h2 className="text-[17px] font-semibold">{sel.name}</h2>
              </div>
              <dl className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="flex flex-col gap-1.5 rounded-lg bg-field px-3 py-2">
                  <dt className="text-xs text-muted">Inizio</dt>
                  <dd className="tabular-nums">{formatTime(start)}</dd>
                </div>
                <div className="flex flex-col gap-1.5 rounded-lg bg-field px-3 py-2">
                  <dt className="text-xs text-muted">Durata</dt>
                  <dd>{sel.seconds} s</dd>
                </div>
              </dl>
              <div className="flex flex-col gap-2">
                <span className="text-xs text-muted">Transizione in uscita</span>
                {isLast ? (
                  <p className="text-[13px] text-faint">È l&apos;ultima clip: il reel finisce qui.</p>
                ) : (
                  <Segmented<Transition>
                    label="Transizione"
                    value={transitions[sel.id] ?? "taglio"}
                    onChange={(t) => setTransition(sel.id, t)}
                    options={TRANSITIONS}
                  />
                )}
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" disabled={selIndex === 0} onClick={() => moveInReel(sel.id, -1)}>
                  <IconArrowLeft size={16} /> Prima
                </Button>
                <Button
                  className="flex-1"
                  disabled={selIndex === reel.length - 1}
                  onClick={() => moveInReel(sel.id, 1)}
                >
                  Dopo <IconArrowRight size={16} />
                </Button>
              </div>
              <Button
                variant="danger"
                className="mt-auto"
                onClick={() => {
                  removeFromReel(sel.id);
                  setSelId(null);
                }}
              >
                <IconTrash size={16} /> Rimuovi dal reel
              </Button>
            </Card>
          </div>

          <section aria-label="Timeline" className="overflow-x-auto rounded-2xl border border-line bg-card px-4 py-3.5">
            <div className="flex min-w-[760px] flex-col gap-2">
              <div className="flex pl-[88px] text-[11px] text-faint tabular-nums">
                {ticks.map((t, i) => (
                  <span key={i} className="flex-1">
                    {t}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <span className="w-[76px] shrink-0 text-xs font-medium text-muted">Video</span>
                <div className="flex h-14 flex-1 gap-[3px]">
                  {reel.map((c, i) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={c.id === sel.id}
                      aria-label={c.name}
                      onClick={() => setSelId(c.id)}
                      className={`relative min-w-0 truncate rounded-lg border-2 px-2 text-left text-[11px] font-bold ${
                        c.id === sel.id ? "border-white" : "border-transparent"
                      }`}
                      style={{ flex: c.seconds, background: thumb(c) }}
                    >
                      {c.name.split(" ")[0]}
                      {i < reel.length - 1 && transitions[c.id] && (
                        <span
                          title={`Transizione: ${transitions[c.id]}`}
                          className="absolute right-1 bottom-1 rounded bg-black/60 px-1 text-[10px] font-semibold"
                        >
                          {transitions[c.id] === "dissolvenza" ? "Dissolv." : "Whip"}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-[76px] shrink-0 text-xs font-medium text-muted">Titoli</span>
                <div className="flex h-[30px] flex-1 text-[11px] font-medium">
                  <div className="flex-[12] rounded-md border border-[#b9a3ff]/60 bg-[#b9a3ff]/35 px-2 py-1.5">Nome + ruolo</div>
                  <div className="flex-[40]" />
                  <div className="flex-[8] rounded-md border border-[#b9a3ff]/60 bg-[#b9a3ff]/35 px-2 py-1.5">Contatti</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-[76px] shrink-0 text-xs font-medium text-muted">Musica</span>
                <div className="h-[30px] flex-1 rounded-md border border-success/50 bg-[repeating-linear-gradient(90deg,rgb(63_191_127/0.55)_0_2px,rgb(63_191_127/0.15)_2px_5px)] px-2 py-1.5 text-[11px] font-bold">
                  Traccia “Northbound” · 118 BPM
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <p className="text-muted">Il reel è vuoto: torna al Generatore per crearne uno.</p>
      )}
    </main>
  );
}

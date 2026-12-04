"use client";

import { useEffect, useState } from "react";
import { ButtonLink, PageTitle } from "@/components/ui";
import { IconExpand, IconPause, IconPlay, IconVolume } from "@/components/icons";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";

export function Player() {
  const { reel, version, projectName } = useReel();
  const [cur, setCur] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);

  const total = reel.reduce((t, c) => t + c.seconds, 0);
  const index = Math.min(cur, Math.max(reel.length - 1, 0));
  const clip = reel[index];
  const start = reel.slice(0, index).reduce((t, c) => t + c.seconds, 0);

  // Simula la riproduzione: avanza di un secondo e passa alla clip successiva.
  useEffect(() => {
    if (!playing || !clip) return;
    const t = setTimeout(() => {
      if (elapsed + 1 < clip.seconds) setElapsed(elapsed + 1);
      else if (index + 1 < reel.length) {
        setCur(index + 1);
        setElapsed(0);
      } else {
        setPlaying(false);
        setElapsed(clip.seconds);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [playing, elapsed, clip, index, reel.length]);

  if (!clip) {
    return (
      <main className="flex flex-col gap-6 px-8 py-7">
        <PageTitle title="Nessun reel" />
        <ButtonLink href="/generatore" variant="primary" className="self-start">
          Vai al Generatore
        </ButtonLink>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-5 px-7 py-6 max-md:px-4">
      <PageTitle
        eyebrow={`${reel.length} clip · ${formatTime(total)}`}
        title={`${projectName} · versione ${version}`}
      >
        <ButtonLink href="/editor">Apri nell&apos;Editor</ButtonLink>
        <ButtonLink href="/esporta" variant="primary">
          Esporta
        </ButtonLink>
      </PageTitle>

      <div
        className="relative min-h-[420px] flex-1 overflow-hidden rounded-2xl"
        style={{ background: thumb(clip) }}
      >
        <div className="absolute top-5 left-6 flex gap-2 text-xs">
          <span className="rounded-md bg-black/50 px-2.5 py-1 font-bold backdrop-blur">
            Clip {index + 1} di {reel.length}
          </span>
          <span className="rounded-md bg-black/50 px-2.5 py-1 font-medium backdrop-blur">{clip.name}</span>
        </div>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pausa" : "Riproduci"}
          className="absolute top-1/2 left-1/2 flex size-20 -translate-1/2 items-center justify-center rounded-full border border-white/35 bg-black/40 text-white backdrop-blur-md"
        >
          {playing ? <IconPause size={30} /> : <IconPlay size={30} />}
        </button>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/85 to-transparent px-5 pt-10 pb-4">
          <div className="flex h-1.5 gap-1">
            {reel.map((c, i) => (
              <div
                key={c.id}
                className={`rounded-full ${i < index ? "bg-white" : i === index ? "bg-accent-soft" : "bg-white/25"}`}
                style={{ flex: c.seconds }}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium tabular-nums">
              {formatTime(start + elapsed)} / {formatTime(total)}
            </span>
            <div className="flex gap-1.5">
              <button type="button" aria-label="Audio" className="flex size-11 items-center justify-center rounded-lg bg-white/10">
                <IconVolume size={18} />
              </button>
              <button type="button" aria-label="Schermo intero" className="flex size-11 items-center justify-center rounded-lg bg-white/10">
                <IconExpand size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {reel.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-current={i === index}
            onClick={() => {
              setCur(i);
              setElapsed(0);
            }}
            className={`overflow-hidden rounded-xl border-2 bg-card text-left ${i === index ? "border-accent" : "border-transparent"}`}
          >
            <div className="h-16" style={{ background: thumb(c) }} />
            <div className="flex justify-between gap-1.5 px-2.5 py-2 text-xs">
              <span className="truncate font-medium">{c.name}</span>
              <span className="text-faint">{formatTime(c.seconds)}</span>
            </div>
          </button>
        ))}
      </div>
    </main>
  );
}

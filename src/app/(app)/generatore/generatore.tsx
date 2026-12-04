"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, PageTitle, Segmented } from "@/components/ui";
import { IconCheck, IconSparkle } from "@/components/icons";
import { thumb, weights } from "@/lib/data";
import { formatTime, pickClips, useReel, type ReelLength } from "@/lib/reel-store";
import { UploadButton } from "./upload";

type Filter = "tutte" | "selezionate" | "escluse";

const scoreColor = (s: number) => (s >= 80 ? "bg-[#8de0a8]" : s >= 60 ? "bg-warning" : "bg-danger");

export function Generatore() {
  const router = useRouter();
  const {
    allClips,
    excluded,
    toggleClip,
    length,
    setLength,
    selected,
    generate,
    mode,
    loading,
    error,
    dismissError,
    uploadNote,
    projectName,
  } = useReel();
  const [filter, setFilter] = useState<Filter>("tutte");
  const [generating, setGenerating] = useState(false);

  const visible = allClips.filter((c) => {
    const isSel = !excluded.includes(c.id);
    return filter === "tutte" || (filter === "selezionate" ? isSel : !isSel);
  });
  const estimate = pickClips(selected, length).reduce(
    (t, id) => t + (allClips.find((c) => c.id === id)?.seconds ?? 0),
    0,
  );

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow={`Progetto · ${projectName}`} title="Generatore">
        <UploadButton />
        <Button
          variant="primary"
          disabled={selected.length === 0 || generating}
          onClick={async () => {
            setGenerating(true);
            await generate();
            router.push("/player");
          }}
        >
          <IconSparkle size={16} /> {generating ? "Generazione…" : "Genera reel"}
        </Button>
      </PageTitle>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-[#f5b2a6]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={dismissError}
            aria-label="Chiudi l'avviso"
            className="-my-1 -mr-2 flex size-7 shrink-0 items-center justify-center rounded text-lg leading-none hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
      {uploadNote && (
        <p role="status" className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-ink-soft">
          {uploadNote}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Clip analizzate" className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] text-ink-soft">
              <strong className="text-white">
                {selected.length} di {allClips.length}
              </strong>{" "}
              clip selezionate · durata stimata <strong className="text-white">{formatTime(estimate)}</strong>
            </p>
            <Segmented<Filter>
              label="Filtro"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "tutte", label: "Tutte" },
                { value: "selezionate", label: "Selezionate" },
                { value: "escluse", label: "Escluse" },
              ]}
            />
          </div>
          {mode === "live" && !loading && allClips.length === 0 && (
            <Card className="flex flex-col items-start gap-3 p-6">
              <h2 className="text-lg font-semibold">Carica le tue prime clip</h2>
              <p className="max-w-lg text-sm leading-relaxed text-muted">
                Ogni video viene analizzato nel tuo browser: nitidezza, esposizione, movimento e colori diventano un
                punteggio. Niente viene inviato a servizi esterni oltre al tuo spazio Reelhub.
              </p>
              <UploadButton variant="primary" />
            </Card>
          )}
          {loading && <p className="text-sm text-faint">Caricamento delle clip…</p>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3.5">
            {visible.map((c) => {
              const isSel = !excluded.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => toggleClip(c.id)}
                  className={`flex flex-col overflow-hidden rounded-xl border-2 bg-card text-left ${
                    isSel ? "border-accent" : "border-transparent opacity-70"
                  }`}
                >
                  <div className="relative h-[118px]" style={{ background: thumb(c) }}>
                    <span
                      className={`absolute top-2.5 left-2.5 rounded-md px-2 py-1 text-xs font-extrabold text-[#0b1220] ${scoreColor(c.score)}`}
                    >
                      {c.score}
                    </span>
                    <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/60 px-1.5 py-0.5 text-xs font-semibold">
                      {formatTime(c.seconds)}
                    </span>
                    {isSel && (
                      <span className="bg-primary absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-full">
                        <IconCheck size={14} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
                    <span className="text-sm font-semibold">{c.name}</span>
                    <span className="text-xs text-faint">{c.tags}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <Card className="flex min-w-0 max-w-[360px] flex-[1_1_300px] flex-col gap-5 p-5">
          <h2 className="text-[17px] font-semibold">Come sceglie l&apos;AI</h2>
          {weights.map((w) => (
            <div key={w.id} className="flex flex-col gap-2">
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-soft">{w.label}</span>
                <span className="font-bold">{w.value}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10">
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${w.value}%` }} />
              </div>
            </div>
          ))}
          <hr className="border-line" />
          <div className="flex flex-col gap-2.5">
            <span className="text-[13px] text-ink-soft">Durata del reel</span>
            <Segmented<ReelLength>
              label="Durata"
              value={length}
              onChange={setLength}
              options={[30, 60, 90].map((v) => ({ value: v as ReelLength, label: `${v}s` }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] text-ink-soft">Stile</span>
            <span className="rounded-lg bg-white/5 px-3.5 py-3 text-[15px] font-medium">
              Cinematico · tagli sul beat
            </span>
          </div>
          <p className="text-xs leading-relaxed text-faint">
            Il punteggio è calcolato nel browser da nitidezza, esposizione, movimento e colori. È un suggerimento:
            clicca una clip per includerla o escluderla prima di generare.
          </p>
        </Card>
      </div>
    </main>
  );
}

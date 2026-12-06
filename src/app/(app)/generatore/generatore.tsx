"use client";

import { useRouter } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { Button, Card, PageTitle, Segmented } from "@/components/ui";
import { IconCheck, IconPlus, IconSparkle, IconTrash } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { StorageMeter } from "@/components/storage-meter";
import { thumb, weights } from "@/lib/data";
import { PRESETS, presetById, presetScore } from "@/lib/presets";
import { autoReel, PACES, type Pace } from "@/lib/autoreel";
import { newSeed, useAiEnabled, useCaptions, usePace, type Captions } from "@/lib/pace";
import { AI_MODEL_MB } from "@/lib/vision-ai";
import { segmentSeconds } from "@/lib/segments";
import { TRANSITIONS } from "@/lib/transitions";
import { PHOTO_SECONDS } from "@/lib/photo-video";
import { formatTime, useReel, type ReelLength } from "@/lib/reel-store";
import { useMe } from "@/lib/me";
import { limitsOf } from "@/lib/plans";
import Link from "next/link";
import { UploadProgressBar } from "./upload";
import { ImportButton, SharedReceiver, SocialWorks } from "./import-sheet";
import { requestImport } from "./cloud-import";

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
    generating,
    music,
    mode,
    loading,
    error,
    dismissError,
    projectName,
    preset: presetId,
    setPreset,
    saveToHistory,
    deleteClipForever,
  } = useReel();
  const [toDelete, setToDelete] = useState<{ id: string; name: string } | null>(null);
  const preset = presetById(presetId);
  const [filter, setFilter] = useState<Filter>("tutte");
  const [pace, setPace] = usePace();
  const [aiChosen, setAiChosen] = useAiEnabled();
  const { me } = useMe();
  // L'analisi AI è dei piani premium (Pro e Studio); in demo è sempre disponibile.
  const aiAllowed = !me || limitsOf(me.plan).ai;
  const ai = aiChosen && aiAllowed;
  const [captions, setCaptions] = useCaptions();
  /** Carosello del telefono: clip in vista. */
  const strip = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(0);
  const slideWidth = () => {
    const el = strip.current;
    const first = el?.firstElementChild as HTMLElement | null;
    return first ? first.offsetWidth + parseFloat(getComputedStyle(el!).columnGap || "0") : 1;
  };
  const goToSlide = (i: number) => strip.current?.scrollTo({ left: i * slideWidth(), behavior: "smooth" });
  const changeFilter = (f: Filter) => {
    setFilter(f);
    setSlide(0);
    strip.current?.scrollTo({ left: 0 });
  };

  const visible = allClips.filter((c) => {
    const isSel = !excluded.includes(c.id);
    return filter === "tutte" || (filter === "selezionate" ? isSel : !isSel);
  });
  const startGenerate = async () => {
    await generate({ seed: newSeed(), pace, ai, captions: captions === "off" ? null : captions });
    void saveToHistory("generato");
    router.push("/player");
  };
  const busy = !!generating;
  const busyLabel = generating
    ? `${generating.label}${generating.ratio < 1 ? ` · ${Math.round(generating.ratio * 100)}%` : "…"}`
    : "";
  const pacePicker = (
    <Segmented<Pace>
      label="Ritmo"
      value={pace}
      onChange={setPace}
      options={PACES.map((p) => ({ value: p.value, label: p.label }))}
    />
  );
  const lengthPicker = (
    <Segmented<ReelLength>
      label="Durata"
      value={length}
      onChange={setLength}
      options={[30, 60, 90].map((v) => ({ value: v as ReelLength, label: `${v}s` }))}
    />
  );
  const estimate = Math.round(
    autoReel(selected, preset, length, { pace }).segments.reduce((t, x) => t + segmentSeconds(x), 0),
  );

  return (
    <main data-haptics className="flex flex-col gap-6 px-8 py-7 max-md:gap-4 max-md:px-4 max-md:pb-0 qhd:px-10">
      <PageTitle eyebrow={`Progetto · ${projectName}`} title="Generatore">
        <ImportButton />
        {/* Sul telefono "Genera reel" sta nella barra in fondo, sempre a portata di pollice. */}
        <Button
          variant="primary"
          disabled={selected.length === 0 || busy}
          onClick={startGenerate}
          className="max-md:hidden"
        >
          <IconSparkle size={16} /> {busy ? "Creazione…" : "Crea showreel"}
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
      <Suspense>
        <SharedReceiver />
      </Suspense>
      <UploadProgressBar />
      {/* Sul computer lo spazio è nella barra laterale; sul telefono qui, vicino al caricamento. */}
      <StorageMeter className="rounded-xl border border-line bg-card px-4 py-3 md:hidden" />
      {generating && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-1.5 rounded-xl border border-line bg-card px-4 py-3"
        >
          <span className="text-sm font-medium">{busyLabel}</span>
          <div className="h-1.5 rounded-full bg-white/10">
            <div
              className="h-1.5 rounded-full bg-accent transition-[width]"
              style={{ width: `${generating.ratio * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Preset per categoria: durata, criteri di scelta, ritmo e transizione. */}
      <section aria-labelledby="preset-title" className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="preset-title" className="text-[0.9375rem] font-semibold">
            Categoria
          </h2>
          <span className="truncate text-xs text-faint">{preset.style}</span>
        </div>
        <div
          role="radiogroup"
          aria-label="Preset per categoria"
          className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2.5 max-md:-mx-4 max-md:flex max-md:snap-x max-md:overflow-x-auto max-md:scroll-px-4 max-md:px-4 max-md:[scrollbar-width:none] qhd:grid-cols-5 qhd:gap-3"
        >
          {PRESETS.map((p) => {
            const on = p.id === preset.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPreset(p.id)}
                className={`flex min-w-0 items-stretch gap-2.5 overflow-hidden rounded-xl border-2 bg-card p-2 text-left transition max-md:w-[10.5rem] max-md:shrink-0 max-md:snap-start qhd:gap-3 qhd:p-3 ${
                  on ? "border-accent" : "border-transparent hover:bg-white/5"
                }`}
              >
                <span
                  aria-hidden
                  className="w-1.5 shrink-0 rounded-full"
                  style={{ background: `linear-gradient(180deg, ${p.colors[0]}, ${p.colors[1]})` }}
                />
                <span className="flex min-w-0 flex-col gap-0.5 py-0.5">
                  <span className="truncate text-[0.8125rem] font-semibold qhd:text-sm">{p.label}</span>
                  <span className="truncate text-[0.6875rem] text-muted qhd:text-xs">{p.hint}</span>
                  <span className="text-[0.6875rem] text-faint tabular-nums qhd:text-xs">
                    {p.length}s · {TRANSITIONS.find((t) => t.value === p.transition)?.label}
                    {p.maxClip ? ` · max ${String(p.maxClip).replace(".", ",")}s` : ""}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Telefono: la durata si sceglie subito, prima delle clip. */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <span className="text-sm text-ink-soft">Durata del reel</span>
        {lengthPicker}
      </div>

      <div className="flex flex-wrap items-start gap-6 max-md:flex-col max-md:gap-4 qhd:grid qhd:grid-cols-[minmax(0,1.32fr)_minmax(38rem,0.98fr)] qhd:items-stretch">
        <section
          aria-label="Clip analizzate"
          className="flex min-w-0 flex-[999_1_35rem] flex-col gap-4 max-md:w-full max-md:flex-none max-md:gap-3 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-white/[0.02] qhd:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[0.9375rem] text-ink-soft max-md:hidden">
              <strong className="text-white">
                {selected.length} di {allClips.length}
              </strong>{" "}
              clip selezionate · durata stimata <strong className="text-white">{formatTime(estimate)}</strong>
            </p>
            <Segmented<Filter>
              className="max-md:w-full"
              label="Filtro"
              value={filter}
              onChange={changeFilter}
              options={[
                { value: "tutte", label: "Tutte" },
                { value: "selezionate", label: "Selezionate" },
                { value: "escluse", label: "Escluse" },
              ]}
            />
          </div>
          {mode === "live" && !loading && allClips.length === 0 && (
            <Card className="flex flex-col items-start gap-3 p-6">
              <h2 className="text-lg font-semibold">Carica le tue prime clip o foto</h2>
              <p className="max-w-lg text-sm leading-relaxed text-muted">
                Ogni video viene analizzato nel tuo browser: nitidezza, esposizione, movimento e colori diventano un
                punteggio. Le foto diventano clip di {PHOTO_SECONDS} secondi con un movimento lento. Niente viene
                inviato a servizi esterni oltre al tuo spazio Reelhub.
              </p>
              <ImportButton variant="primary" />
            </Card>
          )}
          {loading && <p className="text-sm text-faint">Caricamento delle clip…</p>}
          {/* Telefono: carosello da scorrere col dito, la clip successiva si intravede a destra. */}
          <div
            ref={strip}
            onScroll={(e) => {
              const el = e.currentTarget;
              // In fondo l'ultima clip non può allinearsi a sinistra: conta come raggiunta.
              const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
              setSlide(atEnd ? visible.length - 1 : Math.round(el.scrollLeft / slideWidth()));
            }}
            className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-3.5 max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:gap-3 max-md:overflow-x-auto max-md:scroll-px-4 max-md:px-4 max-md:[scrollbar-width:none] qhd:grid-cols-[repeat(auto-fill,minmax(16.5rem,1fr))] qhd:gap-4"
          >
            {visible.map((c) => {
              const isSel = !excluded.includes(c.id);
              const score = presetScore(c, preset);
              return (
                <div key={c.id} className="relative flex max-md:w-[68%] max-md:shrink-0 max-md:snap-start">
                  <button
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => toggleClip(c.id)}
                    className={`flex w-full flex-col overflow-hidden rounded-xl border-2 bg-card text-left ${
                      isSel ? "border-accent" : "border-transparent opacity-70"
                    }`}
                  >
                    <div
                      className="relative h-[7.375rem] max-md:aspect-square max-md:h-auto qhd:aspect-video qhd:h-auto"
                      style={{ background: thumb(c) }}
                    >
                      <span
                        className={`absolute top-2.5 left-2.5 rounded-md px-2 py-1 text-xs font-extrabold text-[#0b1220] ${scoreColor(score)}`}
                        title={`Punteggio per ${preset.label}`}
                      >
                        {score}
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
                    <div className="flex min-w-0 flex-col gap-0.5 py-2.5 pr-12 pl-3">
                      <span className="truncate text-sm font-semibold max-md:text-[0.9375rem]">{c.name}</span>
                      <span className="truncate text-xs text-faint">
                        {c.work ? `${c.work.title || c.work.client} · ` : ""}
                        {c.tags}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Elimina ${c.name}`}
                    title="Elimina la clip"
                    onClick={() => setToDelete({ id: c.id, name: c.name })}
                    className="absolute right-1.5 bottom-1.5 flex size-10 items-center justify-center rounded-lg text-faint hover:bg-white/10 hover:text-[#f5b2a6]"
                  >
                    <IconTrash size={17} />
                  </button>
                </div>
              );
            })}
            {allClips.length > 0 && (
              <button
                type="button"
                onClick={() => requestImport("menu")}
                className="hidden min-h-[14rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-white/[0.015] p-5 text-center transition hover:border-accent/50 hover:bg-white/[0.04] qhd:flex"
              >
                <span className="flex size-10 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent-soft">
                  <IconPlus size={20} />
                </span>
                <span className="text-sm font-semibold text-ink-soft">Importa altre clip o foto</span>
                <span className="max-w-[14rem] text-xs leading-relaxed text-faint">
                  Trascina i file qui oppure clicca per aggiungere materiale al progetto
                </span>
              </button>
            )}
          </div>
          {visible.length > 1 && (
            <div className="flex items-center justify-center gap-3 md:hidden">
              {visible.length <= 12 && (
                <div className="flex gap-1.5">
                  {visible.map((c, i) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Vai alla clip ${i + 1}`}
                      aria-current={i === slide}
                      onClick={() => goToSlide(i)}
                      className="flex size-6 items-center justify-center"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all ${i === slide ? "w-4 bg-accent" : "w-1.5 bg-white/30"}`}
                      />
                    </button>
                  ))}
                </div>
              )}
              <span className="text-xs text-faint tabular-nums">
                {Math.min(slide + 1, visible.length)} / {visible.length}
              </span>
            </div>
          )}
          <SocialWorks />
        </section>

        <Card className="flex min-w-0 max-w-[22.5rem] flex-[1_1_18.75rem] flex-col gap-5 p-5 max-md:w-full max-md:max-w-none max-md:flex-none max-md:p-4 qhd:max-w-none qhd:p-6">
          <div className="flex flex-col gap-2 qhd:flex-row qhd:items-baseline qhd:justify-between qhd:border-b qhd:border-line qhd:pb-3.5">
            <h2 className="text-[1.0625rem] font-semibold">Come sceglie le clip</h2>
            <span className="text-xs text-faint qhd:font-medium qhd:text-accent-soft">Preset: {preset.label}</span>
          </div>
          <div className="flex flex-col gap-5 qhd:grid qhd:flex-1 qhd:grid-cols-2 qhd:gap-7">
            <div className="contents qhd:flex qhd:flex-col qhd:gap-5">
              <div className="order-1 flex flex-col gap-5 qhd:order-none">
                {weights.map((w) => {
                  const value = preset.weights[w.id];
                  return (
                    <div key={w.id} className="flex flex-col gap-2">
                      <div className="flex justify-between text-[0.8125rem]">
                        <span className="text-ink-soft">{w.label}</span>
                        <span className="font-bold">{value}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10">
                        <div className="h-1.5 rounded-full bg-accent transition-all" style={{ width: `${value}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <hr className="order-2 border-line qhd:hidden" />
              <div className="order-7 flex flex-col gap-1.5 qhd:order-none">
                <span className="text-[0.8125rem] text-ink-soft">Stile</span>
                <span className="rounded-lg bg-white/5 px-3.5 py-3 text-[0.9375rem] font-medium">{preset.style}</span>
                <span className="text-xs text-faint">
                  Transizione: {TRANSITIONS.find((t) => t.value === preset.transition)?.label.toLowerCase()} · di ogni
                  clip il tratto migliore
                  {preset.preferVertical ? " · priorità alle clip verticali" : ""}
                </span>
              </div>
              <p className="order-8 text-xs leading-relaxed text-faint qhd:order-none qhd:mt-auto qhd:rounded-xl qhd:border qhd:border-line qhd:bg-white/[0.03] qhd:p-3.5">
                Il punteggio è calcolato nel browser da nitidezza, esposizione, movimento e colori, senza servizi
                esterni. Lo showreel si apre con l&apos;immagine più forte, mette le scene più dinamiche nei punti
                intensi e chiude con i contatti. Clicca una clip per includerla o escluderla.
              </p>
            </div>
            <div className="contents qhd:flex qhd:flex-col qhd:gap-5 qhd:border-l qhd:border-line qhd:pl-7">
              <div className="order-3 flex flex-col gap-2.5 max-md:hidden qhd:order-none">
                <span className="text-[0.8125rem] text-ink-soft">Durata del reel</span>
                {lengthPicker}
              </div>
              <div className="order-4 flex flex-col gap-2.5 qhd:order-none">
                <span className="text-[0.8125rem] text-ink-soft">Ritmo del montaggio</span>
                {pacePicker}
                <span className="text-xs text-faint">
                  {music
                    ? `I tagli cadono sui battiti di «${music.name}».`
                    : "Senza musica il ritmo segue la categoria. Carica un brano nell'Editor per tagliare a tempo."}
                </span>
              </div>
              <div className="order-5 flex items-start gap-3 qhd:order-none">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-[0.8125rem] text-ink-soft">Analisi avanzata (AI)</span>
                  <span className="text-xs leading-relaxed text-faint">
                    Riconosce le scene adatte alla categoria, sceglie l&apos;apertura più d&apos;impatto ed evita le
                    inquadrature quasi uguali. Gira nel browser: la prima volta scarica il modello ({AI_MODEL_MB} MB),
                    poi ogni clip si analizza una volta sola.
                  </span>
                  {!aiAllowed && (
                    <span className="text-xs font-semibold text-accent-soft">
                      Disponibile con Pro e Studio ·{" "}
                      <Link href="/abbonamento" className="underline">
                        vedi i piani
                      </Link>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ai}
                  aria-label="Analisi avanzata (AI)"
                  disabled={!aiAllowed}
                  onClick={() => setAiChosen(!ai)}
                  className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${ai ? "bg-accent" : "bg-white/15"}`}
                >
                  <span
                    className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${ai ? "translate-x-5" : ""}`}
                  />
                </button>
              </div>
              <div className="order-6 flex flex-col gap-2.5 qhd:order-none">
                <span className="text-[0.8125rem] text-ink-soft">Sottopancia automatici</span>
                <Segmented<Captions>
                  label="Sottopancia automatici"
                  value={captions}
                  onChange={setCaptions}
                  options={[
                    { value: "off", label: "No" },
                    { value: "it", label: "Italiano" },
                    { value: "en", label: "English" },
                  ]}
                />
                <span className="text-xs text-faint">
                  Alla prima comparsa di ogni lavoro: titolo, cliente e tipo dai Lavori della Cronologia, altrimenti il
                  nome della clip. Si modificano nell&apos;Editor come gli altri testi.
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Barra fissa in fondo sul telefono: riepilogo e "Genera reel". */}
      <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-canvas/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <p className="text-[0.8125rem] leading-snug text-ink-soft">
          <strong className="text-white">
            {selected.length} di {allClips.length}
          </strong>{" "}
          clip
          <br />
          durata stimata <strong className="text-white">{formatTime(estimate)}</strong>
        </p>
        <Button variant="primary" disabled={selected.length === 0 || busy} onClick={startGenerate}>
          <IconSparkle size={16} /> {busy ? "Creazione…" : "Crea showreel"}
        </Button>
      </div>
      {toDelete && (
        <ConfirmDialog
          title={`Eliminare «${toDelete.name}»?`}
          confirmLabel="Elimina clip"
          onConfirm={() => deleteClipForever(toDelete.id)}
          onClose={() => setToDelete(null)}
        >
          {mode === "live"
            ? "Il video viene cancellato dal tuo spazio e tolto dal reel e dai lavori. Non si può annullare."
            : "La clip di esempio viene tolta da questo dispositivo e dal reel."}
        </ConfirmDialog>
      )}
    </main>
  );
}

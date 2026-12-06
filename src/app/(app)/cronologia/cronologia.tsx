"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, PageTitle, Segmented } from "@/components/ui";
import { IconCopy, IconPen, IconPlay, IconPlus, IconTrash } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { thumb, type Clip } from "@/lib/data";
import { formatTime, useReel, type SavedReel } from "@/lib/reel-store";
import { useReelFormat } from "@/lib/reel-format";
import { formatDate, SAVED_KINDS, worksOf, type Work } from "@/lib/history";
import { WorkDialog } from "./work-dialog";

type Tab = "showreel" | "lavori";

/** Fila di miniature delle clip (al massimo `max`). */
function Strip({ clips, max = 6 }: { clips: Clip[]; max?: number }) {
  return (
    <div className="flex h-12 gap-1 overflow-hidden rounded-lg qhd:h-20">
      {clips.slice(0, max).map((c, i) => (
        <div key={`${c.id}-${i}`} className="min-w-0 flex-1" style={{ background: thumb(c) }} />
      ))}
      {clips.length === 0 && <div className="flex-1 bg-white/5" />}
      {clips.length > max && (
        <div className="flex w-10 shrink-0 items-center justify-center bg-white/10 text-xs font-semibold">
          +{clips.length - max}
        </div>
      )}
    </div>
  );
}

const chip = "rounded-md bg-white/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-ink-soft";

export function Cronologia() {
  const router = useRouter();
  const {
    mode,
    loading,
    projectId,
    allClips,
    reel,
    listSaved,
    saveToHistory,
    restoreSaved,
    removeSaved,
    clearReel,
    saveWork,
    removeWork,
  } = useReel();
  const [, setFormat] = useReelFormat(projectId);
  const [tab, setTab] = useState<Tab>("showreel");
  const [saved, setSaved] = useState<SavedReel[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<
    { kind: "svuota" } | { kind: "showreel"; item: SavedReel } | { kind: "lavoro"; work: Work } | null
  >(null);
  const [editing, setEditing] = useState<{ work: Work | null; clipIds: string[] } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSaved(await listSaved());
    } catch {
      setSaved([]);
    }
  }, [listSaved]);
  // La lista si legge all'apertura e quando cambia il progetto (modalità o caricamento finito).
  const ready = mode === "demo" || (!loading && !!projectId);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura dal database all'apertura
    if (ready) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `refresh` cambia a ogni modifica del reel
  }, [ready, projectId]);

  const byId = new Map(allClips.map((c) => [c.id, c]));
  const works = worksOf(allClips);

  const open = async (item: SavedReel) => {
    setBusy(item.id);
    await restoreSaved(item);
    setFormat(item.mark.format);
    router.push("/player");
  };
  const duplicate = async (item: SavedReel) => {
    setBusy(item.id);
    await restoreSaved(item);
    setFormat(item.mark.format);
    await saveToHistory("salvato", `${item.mark.label} (copia)`, item.mark.format);
    await refresh();
    setBusy(null);
  };
  const saveNow = async () => {
    setBusy("salva");
    await saveToHistory("salvato");
    await refresh();
    setBusy(null);
    setTab("showreel");
  };

  return (
    <main data-haptics className="flex flex-col gap-6 px-8 py-7 max-md:gap-4 max-md:px-4 max-md:py-4 qhd:px-10">
      <PageTitle eyebrow="Showreel e lavori" title="Cronologia">
        <Button variant="danger" disabled={reel.length === 0} onClick={() => setConfirm({ kind: "svuota" })}>
          <IconTrash size={16} /> Svuota reel
        </Button>
        <Button variant="primary" disabled={reel.length === 0 || busy === "salva"} onClick={saveNow}>
          <IconPlus size={16} /> {busy === "salva" ? "Salvataggio…" : "Salva il reel attuale"}
        </Button>
      </PageTitle>

      <Segmented
        label="Sezione"
        className="self-start max-md:self-stretch"
        value={tab}
        onChange={setTab}
        options={[
          { value: "showreel", label: `Showreel salvati${saved ? ` · ${saved.length}` : ""}` },
          { value: "lavori", label: `Lavori · ${works.length}` },
        ]}
      />

      {tab === "showreel" && (
        <section
          className="flex flex-col gap-3 qhd:gap-5 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-white/[0.02] qhd:p-6"
          aria-label="Showreel salvati"
        >
          <p className="text-sm text-muted">
            Ogni showreel creato col Generatore o esportato si salva qui da solo. Riaprirlo sostituisce il montaggio
            attuale (si può annullare dall&apos;Editor).
          </p>
          {saved === null && <p className="text-sm text-faint">Caricamento…</p>}
          {saved?.length === 0 && (
            <Card className="flex flex-col items-start gap-3 p-5">
              <p className="text-sm text-ink-soft">Nessuno showreel salvato per ora.</p>
              <Button variant="primary" onClick={() => router.push("/generatore")}>
                Crea uno showreel
              </Button>
            </Card>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-3.5 qhd:grid-cols-4 qhd:gap-5">
            {saved?.map((item) => {
              const clips = item.timeline.map((e) => byId.get(e.clip_id)).filter((c): c is Clip => !!c);
              return (
                <Card key={item.id} className="flex flex-col gap-3 p-3.5 qhd:gap-4 qhd:p-5">
                  <Strip clips={clips} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-[0.9375rem] font-semibold">{item.mark.label}</span>
                    <span className="text-xs text-faint">{formatDate(item.mark.at, true)}</span>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      <span className={chip}>{SAVED_KINDS[item.mark.kind]}</span>
                      <span className={chip}>{formatTime(item.duration)}</span>
                      <span className={chip}>{item.mark.format}</span>
                      <span className={chip}>{item.count} tratti</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                    <Button variant="primary" disabled={!!busy} onClick={() => open(item)}>
                      <IconPlay size={15} /> {busy === item.id ? "Apertura…" : "Apri"}
                    </Button>
                    <Button
                      aria-label={`Duplica ${item.mark.label}`}
                      title="Apri una copia"
                      disabled={!!busy}
                      onClick={() => duplicate(item)}
                    >
                      <IconCopy size={16} />
                    </Button>
                    <Button
                      variant="danger"
                      aria-label={`Elimina ${item.mark.label} dalla cronologia`}
                      disabled={!!busy}
                      onClick={() => setConfirm({ kind: "showreel", item })}
                    >
                      <IconTrash size={16} />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {tab === "lavori" && (
        <section
          className="flex flex-col gap-3 qhd:gap-5 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-white/[0.02] qhd:p-6"
          aria-label="Lavori"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              I lavori raccolgono le clip per cliente, tipo e data. Una clip appartiene a un solo lavoro.
            </p>
            <Button
              variant="primary"
              className="max-md:w-full"
              onClick={() => setEditing({ work: null, clipIds: [] })}
              disabled={allClips.length === 0}
            >
              <IconPlus size={16} /> Nuovo lavoro
            </Button>
          </div>
          {works.length === 0 && (
            <Card className="p-5 text-sm text-ink-soft">
              Nessun lavoro. Creane uno e scegli le clip che gli appartengono: qui li trovi in ordine di data.
            </Card>
          )}
          <ol className="flex flex-col gap-3 qhd:grid qhd:grid-cols-2 qhd:gap-5">
            {works.map((w) => {
              const clips = w.clipIds.map((id) => byId.get(id)).filter((c): c is Clip => !!c);
              const seconds = clips.reduce((t, c) => t + c.seconds, 0);
              return (
                <li key={w.id}>
                  <Card className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-4 p-3.5 max-md:grid-cols-1 max-md:gap-3 qhd:p-5">
                    <div className="flex flex-col text-center max-md:hidden">
                      <span className="text-[1.375rem] leading-none font-bold">
                        {w.date ? new Date(w.date + "T12:00:00").getDate() : "—"}
                      </span>
                      <span className="text-xs text-faint">
                        {w.date
                          ? new Date(w.date + "T12:00:00").toLocaleDateString("it-IT", {
                              month: "short",
                              year: "numeric",
                            })
                          : "senza data"}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[0.9375rem] font-semibold">
                          {w.title || "Lavoro senza titolo"}
                        </span>
                        <span className="truncate text-xs text-faint">
                          {[w.client, md(w.date)].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {w.kind && <span className={chip}>{w.kind}</span>}
                        <span className={chip}>
                          {clips.length} clip · {formatTime(seconds)}
                        </span>
                      </div>
                      <Strip clips={clips} max={8} />
                    </div>
                    <div className="flex flex-col gap-2 max-md:grid max-md:grid-cols-2">
                      <Button onClick={() => setEditing({ work: w, clipIds: w.clipIds })}>
                        <IconPen size={15} /> Modifica
                      </Button>
                      <Button variant="danger" onClick={() => setConfirm({ kind: "lavoro", work: w })}>
                        <IconTrash size={15} /> Elimina
                      </Button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {editing && (
        <WorkDialog
          work={editing.work}
          clipIds={editing.clipIds}
          clips={allClips}
          onClose={() => setEditing(null)}
          onSave={async (work, ids) => {
            await saveWork(work, ids);
            setEditing(null);
          }}
        />
      )}

      {confirm?.kind === "svuota" && (
        <ConfirmDialog
          title="Svuotare il reel attuale?"
          confirmLabel="Svuota reel"
          onConfirm={async () => {
            await saveToHistory("salvato", "Prima di svuotare");
            clearReel();
            await refresh();
          }}
          onClose={() => setConfirm(null)}
        >
          Il montaggio viene tolto, le clip restano. Prima di svuotare lo salvo qui nella cronologia, così puoi
          riaprirlo.
        </ConfirmDialog>
      )}
      {confirm?.kind === "showreel" && (
        <ConfirmDialog
          title={`Togliere «${confirm.item.mark.label}» dalla cronologia?`}
          confirmLabel="Elimina"
          onConfirm={async () => {
            await removeSaved(confirm.item);
            await refresh();
          }}
          onClose={() => setConfirm(null)}
        >
          Il montaggio attuale e le clip non cambiano.
        </ConfirmDialog>
      )}
      {confirm?.kind === "lavoro" && (
        <ConfirmDialog
          title={`Eliminare il lavoro «${confirm.work.title || "senza titolo"}»?`}
          confirmLabel="Elimina lavoro"
          onConfirm={() => removeWork(confirm.work.id)}
          onClose={() => setConfirm(null)}
        >
          Le clip restano nel Generatore; si toglie solo il raggruppamento.
        </ConfirmDialog>
      )}
    </main>
  );
}

const md = (date: string) =>
  date ? new Date(date + "T12:00:00").toLocaleDateString("it-IT", { dateStyle: "long" }) : "";

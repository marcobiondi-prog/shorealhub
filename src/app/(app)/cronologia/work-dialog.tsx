"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { IconCheck, IconClose } from "@/components/icons";
import { thumb, type Clip } from "@/lib/data";
import { newWorkId, WORK_KINDS, type Work } from "@/lib/history";

const field =
  "min-h-11 w-full rounded-lg border border-line-strong bg-card px-3 text-[0.9375rem] text-ink outline-none focus:border-accent";

/** Crea o modifica un lavoro: titolo, cliente, tipo, data e clip che gli appartengono. */
export function WorkDialog({
  work,
  clipIds,
  clips,
  onClose,
  onSave,
}: {
  work: Work | null;
  clipIds: string[];
  clips: Clip[];
  onClose: () => void;
  onSave: (work: Work, clipIds: string[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Work>(
    work ?? { id: newWorkId(), title: "", client: "", kind: "", date: new Date().toISOString().slice(0, 10) },
  );
  const [ids, setIds] = useState<string[]>(clipIds);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Work>) => setDraft((d) => ({ ...d, ...patch }));
  const valid = (draft.title.trim() || draft.client.trim()) && ids.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <form
        role="dialog"
        aria-modal
        aria-label={work ? "Modifica lavoro" : "Nuovo lavoro"}
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          setBusy(true);
          try {
            await onSave({ ...draft, title: draft.title.trim(), client: draft.client.trim() }, ids);
          } finally {
            setBusy(false);
          }
        }}
        className="flex max-h-[88vh] w-full max-w-xl flex-col gap-3.5 overflow-y-auto rounded-t-2xl border border-line-strong bg-raised p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[1rem] font-semibold">{work ? "Modifica lavoro" : "Nuovo lavoro"}</h2>
          <button
            type="button"
            aria-label="Chiudi"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10"
          >
            <IconClose size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
          <label className="flex flex-col gap-1 text-xs font-semibold text-faint">
            Titolo
            <input
              className={field}
              value={draft.title}
              maxLength={60}
              placeholder="Spot primavera"
              onChange={(e) => set({ title: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-faint">
            Cliente
            <input
              className={field}
              value={draft.client}
              maxLength={60}
              placeholder="Caffè Nero"
              onChange={(e) => set({ client: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-faint">
            Tipo
            <select className={field} value={draft.kind} onChange={(e) => set({ kind: e.target.value })}>
              <option value="">—</option>
              {WORK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-faint">
            Data
            <input type="date" className={field} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-semibold text-faint">Clip del lavoro · {ids.length} selezionate</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.125rem,1fr))] gap-2">
            {clips.map((c) => {
              const on = ids.includes(c.id);
              const other = c.work && c.work.id !== draft.id ? c.work : null;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setIds((x) => (on ? x.filter((i) => i !== c.id) : [...x, c.id]))}
                  className={`flex flex-col overflow-hidden rounded-lg border-2 bg-card text-left ${on ? "border-accent" : "border-transparent"}`}
                >
                  <span className="relative block h-14" style={{ background: thumb(c) }}>
                    {on && (
                      <span className="bg-primary absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full">
                        <IconCheck size={12} strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className="truncate px-2 pt-1.5 text-xs font-semibold">{c.name}</span>
                  <span className="truncate px-2 pb-1.5 text-[0.6875rem] text-faint">
                    {other ? `ora in: ${other.title || other.client}` : " "}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 max-md:grid max-md:grid-cols-2">
          <Button onClick={onClose}>Annulla</Button>
          <Button type="submit" variant="primary" disabled={!valid || busy}>
            {busy ? "Salvataggio…" : "Salva lavoro"}
          </Button>
        </div>
      </form>
    </div>
  );
}

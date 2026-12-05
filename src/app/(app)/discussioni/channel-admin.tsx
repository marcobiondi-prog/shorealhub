"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IconClose, IconPlus, IconTrash } from "@/components/icons";
import { Button } from "@/components/ui";
import { db } from "@/lib/supabase/community";
import type { ChannelRow } from "@/lib/supabase/types";

/** Nome del canale come appare dopo «#»: minuscole, trattini al posto degli spazi. */
export const channelSlug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

/** Senza i permessi nel database (script non ancora eseguito) Supabase risponde con un errore di autorizzazione. */
const explain = (e: { code?: string; message: string }) =>
  e.code === "42501" || /row-level security/i.test(e.message)
    ? "Il database non permette ancora di gestire i canali: esegui lo script «canali_admin» nel pannello SQL di Supabase."
    : e.code === "23505"
      ? "Esiste già un canale con questo nome."
      : e.message;

/** Solo per gli amministratori: crea un canale nuovo in fondo all'elenco. */
export function NewChannelButton({
  channels,
  onCreated,
}: {
  channels: ChannelRow[];
  onCreated: (c: ChannelRow) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = channelSlug(name);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const create = async () => {
    if (!id) return;
    setBusy(true);
    setError(null);
    const position = Math.max(-1, ...channels.map((c) => c.position)) + 1;
    const row = { id, topic: topic.trim() || "Nuovo canale", position };
    const { error: e } = await db().from("channels").insert(row);
    setBusy(false);
    if (e) return setError(explain(e));
    onCreated(row);
    setOpen(false);
    setName("");
    setTopic("");
  };

  return (
    <>
      <button
        type="button"
        aria-label="Nuovo canale"
        title="Nuovo canale"
        onClick={() => setOpen(true)}
        className="flex size-7 items-center justify-center rounded-lg text-faint hover:bg-white/10 hover:text-ink"
      >
        <IconPlus size={16} />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center"
          onClick={() => setOpen(false)}
        >
          <form
            role="dialog"
            aria-label="Nuovo canale"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
            className="flex w-full max-w-md flex-col gap-4 rounded-t-2xl border border-line-strong bg-raised p-5 shadow-2xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[1.0625rem] font-semibold">Nuovo canale</h2>
              <button
                type="button"
                aria-label="Chiudi"
                onClick={() => setOpen(false)}
                className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10"
              >
                <IconClose size={18} />
              </button>
            </div>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted">Nome</span>
              <span className="flex h-11 items-center gap-1 rounded-lg border border-line-strong bg-field px-3 focus-within:border-accent/60">
                <span className="text-faint">#</span>
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="color-grading"
                  maxLength={60}
                  className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint"
                />
              </span>
              {name && id !== name.trim() && <span className="text-xs text-faint">Diventa #{id || "…"}</span>}
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted">Descrizione</span>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Di cosa si parla in questo canale"
                maxLength={120}
                className="h-11 rounded-lg border border-line-strong bg-field px-3 text-ink outline-none placeholder:text-faint focus:border-accent/60"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => setOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" variant="primary" disabled={!id || busy}>
                {busy ? "Creo…" : "Crea canale"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

/** Solo per gli amministratori: elimina il canale con tutti i suoi messaggi, dopo una conferma. */
export function DeleteChannelButton({
  channel,
  onDeleted,
  onError,
}: {
  channel: ChannelRow;
  onDeleted: (id: string) => void;
  onError: (message: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Elimina il canale ${channel.id}`}
        title="Elimina canale"
        onClick={() => setConfirm(true)}
        className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg bg-bar text-faint opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <IconTrash size={15} />
      </button>
      {confirm && (
        <ConfirmDialog
          title={`Eliminare #${channel.id}?`}
          confirmLabel="Elimina canale"
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            const { error: e, count } = await db().from("channels").delete({ count: "exact" }).eq("id", channel.id);
            setConfirm(false);
            if (e) return onError(explain(e));
            // Nessuna riga toccata: la policy non c'è ancora e Supabase non dà errore.
            if (!count) return onError(explain({ code: "42501", message: "" }));
            onDeleted(channel.id);
          }}
        >
          Spariscono anche tutti i messaggi del canale, per tutti. Non si può annullare.
        </ConfirmDialog>
      )}
    </>
  );
}

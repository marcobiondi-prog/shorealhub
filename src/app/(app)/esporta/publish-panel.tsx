"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui";
import { IconShare, IconTrophy } from "@/components/icons";
import { PlanNotice } from "@/components/plan-notice";
import { useMe } from "@/lib/me";
import { PLAN_NAMES, limitsOf, planOf } from "@/lib/plans";
import { MAX_SHOWCASE_BYTES, publishReel } from "@/lib/publish";
import type { ShowcaseCategory } from "@/lib/supabase/types";

export type ExportedFile = {
  blob: Blob;
  name: string;
  extension: string;
  width: number;
  height: number;
  duration: number;
};

const CATEGORIES: ShowcaseCategory[] = ["Commercial", "Documentario", "Motion e 3D", "Studenti"];
const field =
  "min-h-10 rounded-[0.625rem] border border-line-strong bg-field px-3 text-sm text-ink outline-none focus:border-accent";

/** Dopo l'esportazione: pubblicazione in classifica e condivisione del file. */
export function PublishPanel({ file, defaultTitle }: { file: ExportedFile | null; defaultTitle: string }) {
  const { me } = useMe();
  const [title, setTitle] = useState(defaultTitle);
  const [category, setCategory] = useState<ShowcaseCategory>("Commercial");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [published, setPublished] = useState<string | null>(null);

  const shareable =
    !!file &&
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: [new File([file.blob], file.name, { type: file.blob.type })] });
  const tooBig = !!file && file.blob.size > MAX_SHOWCASE_BYTES;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Pubblica e condividi</h2>
      {!file && (
        <p className="text-[0.8125rem] text-muted">
          Esporta il reel: poi potrai pubblicarlo in classifica o condividerlo.
        </p>
      )}

      {!limitsOf(me?.plan).publish ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <IconTrophy size={17} /> Classifica della community
          </span>
          <PlanNotice>
            Con il piano {PLAN_NAMES[planOf(me?.plan)]} puoi votare i reel degli altri; per pubblicare il tuo in
            classifica serve il piano Pro o Studio.
          </PlanNotice>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file || !me) return;
            setState("busy");
            try {
              const row = await publishReel({
                ownerId: me.id,
                blob: file.blob,
                extension: file.extension,
                title: title.trim() || defaultTitle,
                category,
                duration: file.duration,
                width: file.width,
                height: file.height,
              });
              setPublished(row.id);
              setState("done");
            } catch (err) {
              setMessage((err as Error).message);
              setState("error");
            }
          }}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <IconTrophy size={17} /> Classifica della community
          </span>
          <div className="grid grid-cols-[1fr_auto] gap-2.5 max-sm:grid-cols-1">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Titolo
              <input className={field} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Categoria
              <select
                className={field}
                value={category}
                onChange={(e) => setCategory(e.target.value as ShowcaseCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={!file || tooBig || state === "busy" || state === "done"}>
              {state === "busy" ? "Pubblicazione…" : state === "done" ? "Pubblicato" : "Pubblica in classifica"}
            </Button>
            {published && (
              <Link href={`/classifica?reel=${published}`} className="text-sm text-accent-soft underline">
                Guardalo in classifica
              </Link>
            )}
            {tooBig && (
              <span className="text-[0.8125rem] text-warning">Oltre 50 MB: esporta in 720p per pubblicarlo.</span>
            )}
            {state === "error" && (
              <span role="alert" className="text-[0.8125rem] text-danger">
                {message}
              </span>
            )}
          </div>
          <span className="text-xs text-faint">
            Il reel sarà visibile a tutti gli utenti registrati, che potranno votarlo.
          </span>
        </form>
      )}

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <IconShare size={17} /> Social
        </span>
        <p className="text-[0.8125rem] text-muted">
          {shareable
            ? "Condividi il file direttamente con le app del dispositivo: Instagram, TikTok, WhatsApp, YouTube…"
            : "Scarica il file e caricalo sul social che preferisci. Da telefono puoi condividerlo direttamente con le app."}
        </p>
        {shareable && file && (
          <Button
            className="self-start"
            onClick={async () => {
              try {
                await navigator.share({
                  files: [new File([file.blob], file.name, { type: file.blob.type })],
                  title: title || defaultTitle,
                });
              } catch {
                /* condivisione annullata */
              }
            }}
          >
            <IconShare size={16} /> Condividi il file
          </Button>
        )}
      </div>
    </section>
  );
}

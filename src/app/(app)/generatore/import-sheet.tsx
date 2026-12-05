"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { IconClose, IconPlay, IconPlus, IconShare, IconTrash, IconUpload } from "@/components/icons";
import { useMe } from "@/lib/me";
import { PHOTO_TYPES } from "@/lib/photo-video";
import { uploadPercent, useReel } from "@/lib/reel-store";
import { takeSharedInbox } from "@/lib/shared-inbox";
import { openConnectWindow } from "@/lib/google/drive";
import {
  GoogleRows,
  iconBoxClass,
  requestImport,
  useImportRequest,
  VimeoPanel,
  VimeoRow,
  type ImportJob,
} from "./cloud-import";
import { PLATFORM_LABEL, useSocialWorks, type Platform, type SocialWork } from "@/lib/social-links";

const ACCEPT = `video/mp4,video/quicktime,video/webm,video/x-matroska,${PHOTO_TYPES.join(",")}`;

/** Proprietario dei lavori dai social: l'utente collegato, oppure "demo". */
function useOwner() {
  const { me } = useMe();
  const { mode } = useReel();
  return mode === "live" ? (me?.id ?? null) : "demo";
}

const BRAND: Record<Platform, string> = {
  youtube: "bg-[#ff0033]",
  instagram: "bg-[linear-gradient(45deg,#f9a825,#e1306c_45%,#833ab4)]",
  tiktok: "bg-black ring-1 ring-white/25",
  vimeo: "bg-[#17d5ff] text-black",
  altro: "bg-white/15",
};

function PlatformBadge({ platform, className = "" }: { platform: Platform; className?: string }) {
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[0.6875rem] font-bold text-white ${BRAND[platform]} ${className}`}>
      {PLATFORM_LABEL[platform]}
    </span>
  );
}

/** Pulsante "Importa" del Generatore: apre il cassetto con tutte le provenienze. */
export function ImportButton({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState<{ view: "menu" | "vimeo" } | null>(null);
  const { uploading, uploadProgress } = useReel();
  // Ritorno da Vimeo (o altra richiesta): il cassetto si riapre sulla vista giusta, una volta per richiesta.
  const req = useImportRequest();
  const [seen, setSeen] = useState(0);
  if (req && req.n !== seen && variant === "secondary") {
    setSeen(req.n);
    setOpen({ view: req.view });
  }
  return (
    <>
      <Button variant={variant} disabled={uploading > 0} onClick={() => setOpen({ view: "menu" })}>
        <IconUpload size={16} />
        {uploading > 0
          ? `Caricamento${uploadProgress ? ` ${Math.round(uploadPercent(uploadProgress) * 100)}%` : ""}…`
          : "Importa lavori"}
      </Button>
      {open && <ImportSheet initialView={open.view} onClose={() => setOpen(null)} />}
    </>
  );
}

function ImportSheet({ onClose, initialView }: { onClose: () => void; initialView: "menu" | "vimeo" }) {
  const input = useRef<HTMLInputElement>(null);
  const { mode, loading, uploadFiles } = useReel();
  const live = mode === "live";
  const { add } = useSocialWorks(useOwner());
  const [link, setLink] = useState("");
  const [linkNote, setLinkNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [view, setView] = useState(initialView);
  const [note, setNote] = useState<{ ok: boolean; text: string; reconnect?: boolean } | null>(null);
  const [busy, setBusy] = useState<{ text: string; abort: AbortController } | null>(null);

  /** Scarica i file scelti (Drive, Foto, Vimeo), chiude il cassetto e li carica come clip. */
  const run = useCallback(
    (job: ImportJob) => {
      const abort = new AbortController();
      setNote(null);
      setBusy({ text: "Un momento…", abort });
      void job((text) => setBusy((b) => (b ? { ...b, text } : b)), abort.signal)
        .then(async (files) => {
          setBusy(null);
          if (abort.signal.aborted || !files.length) return;
          onClose();
          await uploadFiles(files);
        })
        .catch((e: Error) => {
          setBusy(null);
          if (!abort.signal.aborted) setNote({ ok: false, text: e.message || "Importazione non riuscita." });
        });
    },
    [onClose, uploadFiles],
  );
  const onNote = useCallback((n: typeof note) => setNote(n), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const addLink = () => {
    const r = add(link);
    if (r === "ok") {
      setLink("");
      setLinkNote({ ok: true, text: "Aggiunto ai Lavori dai social, qui sotto nel Generatore." });
    } else
      setLinkNote({
        ok: false,
        text: r === "doppio" ? "Questo link c'è già." : "Link non valido: incolla l'indirizzo completo del video.",
      });
  };
  const addLinks = (links: string[]) => links.filter((l) => add(l) === "ok").length;

  const row = "flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white/[0.06]";
  const iconBox = iconBoxClass;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <button
        type="button"
        aria-label="Chiudi"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importa i tuoi lavori"
        className="relative flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto rounded-t-3xl border border-line-strong bg-raised px-4 pt-2 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl md:max-w-[30rem] md:rounded-3xl md:pt-5"
      >
        <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-white/20 md:hidden" />
        <div className="flex items-start gap-3 px-1">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="text-lg font-semibold">Importa i tuoi lavori</h2>
            <p className="text-[0.8125rem] text-muted">
              Video e foto diventano clip da montare; i link restano come riferimento.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="-mr-1 flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
          >
            <IconClose size={18} />
          </button>
        </div>

        {note && (
          <div
            role="status"
            className={`flex flex-col items-start gap-2 rounded-xl px-3 py-2.5 text-[0.8125rem] ${note.ok ? "bg-[#8de0a8]/10 text-[#8de0a8]" : "bg-danger/10 text-[#f5b2a6]"}`}
          >
            {note.text}
            {note.reconnect && (
              <Button onClick={() => openConnectWindow({ next: "/generatore", foto: "1" })}>
                Consenti Google Foto
              </Button>
            )}
          </div>
        )}
        {busy ? (
          <div className="flex flex-col items-center gap-4 px-2 py-8 text-center">
            <span className="size-9 animate-spin rounded-full border-[0.1875rem] border-white/15 border-t-accent" />
            <p className="max-w-sm text-sm text-ink-soft">{busy.text}</p>
            <Button
              onClick={() => {
                busy.abort.abort();
                setBusy(null);
              }}
            >
              Annulla
            </Button>
          </div>
        ) : view === "vimeo" ? (
          <VimeoPanel live={live} onBack={() => setView("menu")} run={run} addLinks={addLinks} />
        ) : (
          <>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (!files.length) return;
                onClose();
                await uploadFiles(files);
              }}
            />
            <button
              type="button"
              disabled={!live || loading}
              onClick={() => input.current?.click()}
              className={`${row} disabled:opacity-60`}
            >
              <span className={`${iconBox} bg-accent/20 text-accent`}>
                <IconUpload size={20} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[0.9375rem] font-semibold">Dal dispositivo</span>
                <span className="text-[0.8125rem] text-muted">
                  {live ? "Video e foto dalla galleria o dai file" : "Disponibile quando Supabase è configurato"}
                </span>
              </span>
            </button>
            <GoogleRows live={live} run={run} onNote={onNote} />
            <VimeoRow onOpen={() => setView("vimeo")} />

            <div className="flex flex-col gap-2.5 rounded-2xl bg-white/[0.04] p-3">
              <div className="flex items-center gap-3">
                <span className={`${iconBox} bg-white/10`}>
                  <span className="flex -space-x-1.5">
                    <span className={`size-4 rounded-full ${BRAND.youtube}`} />
                    <span className={`size-4 rounded-full ${BRAND.instagram}`} />
                    <span className={`size-4 rounded-full ${BRAND.tiktok}`} />
                  </span>
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[0.9375rem] font-semibold">Link da YouTube, Instagram, TikTok, Vimeo</span>
                  <span className="text-[0.8125rem] text-muted">Anteprima e link al lavoro pubblicato</span>
                </span>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addLink();
                }}
              >
                <input
                  type="url"
                  inputMode="url"
                  value={link}
                  onChange={(e) => {
                    setLink(e.target.value);
                    setLinkNote(null);
                  }}
                  placeholder="https://youtu.be/…"
                  aria-label="Link del lavoro"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas px-3 text-[0.9375rem] outline-none placeholder:text-faint focus:border-accent"
                />
                <Button variant="primary" type="submit" disabled={!link.trim()}>
                  <IconPlus size={16} /> Aggiungi
                </Button>
              </form>
              {linkNote && (
                <p role="status" className={`text-[0.8125rem] ${linkNote.ok ? "text-[#8de0a8]" : "text-[#f5b2a6]"}`}>
                  {linkNote.text}
                </p>
              )}
            </div>

            <div className={row}>
              <span className={`${iconBox} bg-white/10`}>
                <IconShare size={20} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[0.9375rem] font-semibold">Condividi verso Reelhub</span>
                <span className="text-[0.8125rem] leading-snug text-muted">
                  Su Android, con Reelhub installata: da Galleria, YouTube o Instagram tocca Condividi e scegli Reelhub.
                </span>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Raccoglie ciò che è arrivato con "Condividi verso Reelhub" (?condivisi=1):
 * i video e le foto si caricano come le altre clip, i link diventano Lavori dai social.
 */
export function SharedReceiver() {
  const params = useSearchParams();
  const router = useRouter();
  const flag = params.get("condivisi");
  const owner = useOwner();
  const { mode, loading, uploadFiles } = useReel();
  const { add } = useSocialWorks(owner);
  const [message, setMessage] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (flag === null || done.current || loading || !owner) return;
    done.current = true;
    router.replace("/generatore", { scroll: false });
    void takeSharedInbox().then(async ({ files, links }) => {
      if (flag === "0") {
        setMessage("Non ho ricevuto i file: apri Reelhub una volta e riprova a condividere.");
        return;
      }
      const added = links.filter((l) => add(l) === "ok").length;
      const parts: string[] = [];
      if (files.length && mode !== "live")
        parts.push(
          files.length === 1
            ? "1 file ricevuto: nella demo non si carica."
            : `${files.length} file ricevuti: nella demo non si caricano.`,
        );
      if (added) parts.push(`${added === 1 ? "1 link aggiunto" : `${added} link aggiunti`} ai Lavori dai social.`);
      if (!files.length && !added) parts.push("Non ho trovato video, foto o link da importare.");
      setMessage(parts.join(" ") || null);
      if (files.length && mode === "live") await uploadFiles(files);
    });
  }, [flag, loading, owner, mode, add, uploadFiles, router]);

  // Ritorno dal collegamento con Vimeo: riapre il cassetto sui video, oppure spiega cosa non è andato.
  const vimeo = params.get("vimeo");
  useEffect(() => {
    if (!vimeo) return;
    router.replace("/generatore", { scroll: false });
    void Promise.resolve().then(() => {
      if (vimeo === "collegato") requestImport("vimeo");
      else if (vimeo !== "annullato")
        setMessage(
          vimeo === "errore-chiavi"
            ? "Vimeo non ha accettato le chiavi dell'app: controlla VIMEO_CLIENT_ID e VIMEO_CLIENT_SECRET su Vercel."
            : vimeo === "non-configurato"
              ? "Vimeo non è ancora configurato su Reelhub."
              : "Collegamento a Vimeo non riuscito: riprova.",
        );
    });
  }, [vimeo, router]);

  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-lg border border-accent/30 bg-accent/[0.07] px-4 py-3 text-sm"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={() => setMessage(null)}
        aria-label="Chiudi l'avviso"
        className="-my-1 -mr-2 flex size-7 shrink-0 items-center justify-center rounded text-lg leading-none hover:bg-white/10"
      >
        ×
      </button>
    </div>
  );
}

/** Sezione "Lavori dai social": anteprime con link, da aprire o togliere. */
export function SocialWorks() {
  const { works, remove } = useSocialWorks(useOwner());
  if (!works.length) return null;
  return (
    <section aria-label="Lavori dai social" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[1.0625rem] font-semibold">Lavori dai social</h2>
        <span className="text-xs text-faint">Riferimenti: non entrano nel montaggio</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-3.5 max-md:grid-cols-2 max-md:gap-3">
        {works.map((w) => (
          <WorkCard key={w.id} work={w} onRemove={() => remove(w.id)} />
        ))}
      </div>
    </section>
  );
}

function WorkCard({ work: w, onRemove }: { work: SocialWork; onRemove: () => void }) {
  const host = (() => {
    try {
      return new URL(w.url).hostname.replace(/^www\./, "");
    } catch {
      return w.url;
    }
  })();
  return (
    <div className="relative flex flex-col overflow-hidden rounded-xl border border-line bg-card">
      <a href={w.url} target="_blank" rel="noopener noreferrer" className="flex flex-col">
        <div className={`relative aspect-video ${w.thumb ? "bg-black" : BRAND[w.platform]}`}>
          {w.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={w.thumb}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-black/25 text-white">
                <IconPlay size={20} />
              </span>
            </span>
          )}
          <PlatformBadge platform={w.platform} className="absolute top-2 left-2" />
        </div>
        <div className="flex flex-col gap-0.5 px-3 py-2.5">
          <span className="line-clamp-2 text-[0.875rem] leading-snug font-semibold">{w.title ?? host}</span>
          <span className="truncate text-xs text-faint">{w.author ?? host}</span>
        </div>
      </a>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Togli ${w.title ?? "il link"}`}
        className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
      >
        <IconTrash size={15} />
      </button>
    </div>
  );
}

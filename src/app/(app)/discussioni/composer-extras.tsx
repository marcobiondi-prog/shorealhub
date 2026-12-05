"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconArrowLeft, IconFile, IconFilm, IconImage, IconPlus, IconSmile } from "@/components/icons";
import { EMOJIS } from "@/lib/chat-extras";
import { useDrive } from "@/lib/google/drive";
import { formatTime } from "@/lib/reel-store";
import type { ShowcaseRankingRow } from "@/lib/supabase/types";
import { pendingFrom, type Pending } from "./attachments";

const VIDEO_MAX = 50 * 1024 * 1024;
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,.odt,.ods,.odp,.csv,.zip,.key,.pages,.numbers";

/** Pulsanti + (allegati) ed emoji della barra di scrittura, con i loro pannelli. */
export function ComposerExtras({
  myReels,
  onReel,
  onFile,
  onEmoji,
  onError,
}: {
  /** null nella demo: niente reel pubblicati da allegare. */
  myReels: ShowcaseRankingRow[] | null;
  onReel?: (r: ShowcaseRankingRow) => void;
  onFile: (p: Pending) => void;
  onEmoji: (e: string) => void;
  onError: (message: string) => void;
}) {
  const [open, setOpen] = useState<null | "menu" | "reels" | "emoji">(null);
  const media = useRef<HTMLInputElement>(null);
  const docs = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const drive = useDrive();

  // Un tocco fuori chiude il pannello.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const pick = (file: File | undefined, doc: boolean) => {
    if (!file) return;
    if (!doc && file.type.startsWith("video/") && file.size > VIDEO_MAX)
      return onError("Il video supera i 50 MB: accorcialo o esportalo più leggero.");
    if (!doc && !file.type.startsWith("video/") && !file.type.startsWith("image/"))
      return onError("Scegli una foto o un video.");
    onFile(pendingFrom(file, doc));
  };

  const item = "flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] hover:bg-white/10";

  return (
    <div ref={root} className="flex shrink-0 items-center">
      <input
        ref={media}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0], false);
          e.target.value = "";
        }}
      />
      <input
        ref={docs}
        type="file"
        accept={DOC_ACCEPT}
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0], true);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        aria-label="Allega"
        aria-expanded={open === "menu" || open === "reels"}
        onClick={() => setOpen((o) => (o === "menu" || o === "reels" ? null : "menu"))}
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10 hover:text-ink ${
          open === "menu" || open === "reels" ? "bg-white/10 text-ink" : "text-muted"
        }`}
      >
        <IconPlus
          size={20}
          className={`transition-transform ${open === "menu" || open === "reels" ? "rotate-45" : ""}`}
        />
      </button>
      <button
        type="button"
        aria-label="Emoji"
        aria-expanded={open === "emoji"}
        onClick={() => setOpen((o) => (o === "emoji" ? null : "emoji"))}
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10 hover:text-ink ${
          open === "emoji" ? "bg-white/10 text-ink" : "text-muted"
        }`}
      >
        <IconSmile size={20} />
      </button>

      {open === "menu" && (
        <div className="absolute bottom-full left-0 z-20 mb-2 flex w-72 max-w-full flex-col rounded-2xl border border-line-strong bg-raised p-1.5 shadow-2xl">
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(null);
              media.current?.click();
            }}
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent/20 text-accent-soft">
              <IconImage size={18} />
            </span>
            Foto o video
          </button>
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(null);
              if (drive.connected === false) return onError("Per inviare documenti collega Google Drive dal Profilo.");
              docs.current?.click();
            }}
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent/20 text-accent-soft">
              <IconFile size={18} />
            </span>
            <span className="flex flex-col">
              Documento
              <span className="text-[0.75rem] text-faint">PDF, Word, Excel… tramite Google Drive</span>
            </span>
          </button>
          {myReels && (
            <button type="button" className={item} onClick={() => setOpen("reels")}>
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent/20 text-accent-soft">
                <IconFilm size={18} />
              </span>
              Reel pubblicato
            </button>
          )}
        </div>
      )}

      {open === "reels" && myReels && (
        <div className="absolute bottom-full left-0 z-20 mb-2 flex w-80 max-w-full flex-col rounded-2xl border border-line-strong bg-raised p-1.5 shadow-2xl">
          <button
            type="button"
            onClick={() => setOpen("menu")}
            className="flex min-h-10 items-center gap-2 px-2 text-[0.8125rem] text-faint"
          >
            <IconArrowLeft size={16} /> I tuoi reel pubblicati
          </button>
          {myReels.length === 0 ? (
            <span className="px-3 py-2 text-sm text-muted">
              Nessun reel pubblicato.{" "}
              <Link href="/esporta" className="text-accent-soft underline">
                Pubblicalo da Esporta
              </Link>
            </span>
          ) : (
            myReels.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onReel?.(r);
                  setOpen(null);
                }}
                className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-left text-sm hover:bg-white/10"
              >
                <span className="truncate">{r.title}</span>
                <span className="text-xs text-faint">{formatTime(Math.round(r.duration_seconds))}</span>
              </button>
            ))
          )}
        </div>
      )}

      {open === "emoji" && (
        <div className="absolute bottom-full left-0 z-20 mb-2 grid w-[21.25rem] max-w-full grid-cols-8 gap-0.5 rounded-2xl border border-line-strong bg-raised p-2 shadow-2xl">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={e}
              onClick={() => onEmoji(e)}
              className="flex aspect-square items-center justify-center rounded-lg text-[1.5rem] hover:bg-white/10"
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

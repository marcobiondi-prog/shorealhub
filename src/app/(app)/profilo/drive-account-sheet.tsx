"use client";

import { useEffect, useState } from "react";
import { Avatar, type Me } from "@/lib/me";

const connectUrl = (params: Record<string, string>) =>
  `/api/google/connect?${new URLSearchParams({ next: "/profilo", ...params }).toString()}`;

/**
 * Cassetto per scegliere l'account Google da collegare: dal basso sul telefono, al centro sul computer
 * (con lo sfondo sfocato).
 * Propone l'account con cui si è entrati in Reelhub; «Usa un altro account» apre la lista di Google.
 */
export function DriveAccountSheet({ me, onClose }: { me: Me; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState<string | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const go = (key: string, href: string) => {
    setGoing(key);
    window.location.assign(href);
  };

  const row =
    "flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-60";

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center transition-[background-color,backdrop-filter] duration-300 md:items-center ${
        open ? "bg-black/55 md:bg-black/40 md:backdrop-blur-md" : "bg-black/0 md:backdrop-blur-0"
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal
        aria-label="Scegli l'account Google"
        onClick={(e) => e.stopPropagation()}
        className={`flex w-full max-w-md flex-col gap-1 rounded-t-3xl border border-line-strong bg-raised px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl transition-transform duration-300 ease-out md:rounded-2xl md:pt-4 ${
          open ? "translate-y-0" : "translate-y-full md:translate-y-4"
        }`}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/25 md:hidden" aria-hidden />
        <div className="flex items-center gap-2.5 px-3 pb-2">
          <GoogleG />
          <div className="flex flex-col">
            <h2 className="text-[16px] font-semibold">Scegli un account</h2>
            <span className="text-[13px] text-muted">per salvare i file nel suo Google Drive</span>
          </div>
        </div>

        <button
          type="button"
          className={row}
          disabled={!!going}
          onClick={() => go("me", connectUrl({ account: me.email }))}
        >
          <Avatar name={me.name} color={me.color} src={me.avatar} size={40} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{me.name}</span>
            <span className="truncate text-[13px] text-muted">{me.email}</span>
          </span>
          <span className="shrink-0 text-xs text-faint">{going === "me" ? "Apertura…" : "Account di Reelhub"}</span>
        </button>

        <button
          type="button"
          className={row}
          disabled={!!going}
          onClick={() => go("other", connectUrl({ altro: "1" }))}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong text-muted">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="10" cy="8" r="3.5" />
              <path d="M3.5 19c.8-3.2 3.4-5 6.5-5 1.3 0 2.5.3 3.5.9M18 14v6M15 17h6" strokeLinecap="round" />
            </svg>
          </span>
          <span className="flex flex-1 flex-col">
            <span className="text-sm font-semibold">Usa un altro account</span>
            <span className="text-[13px] text-muted">Scegli tra gli account Google del dispositivo</span>
          </span>
          {going === "other" && <span className="shrink-0 text-xs text-faint">Apertura…</span>}
        </button>

        <p className="px-3 pt-2 text-xs leading-relaxed text-faint">
          Reelhub potrà vedere e modificare solo i file che crea lui, nella cartella «Reelhub». Il resto del tuo Drive
          resta privato.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-1 min-h-11 rounded-xl text-sm font-semibold text-muted hover:bg-white/[0.06] hover:text-ink"
        >
          Annulla
        </button>
      </div>
    </div>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-7 shrink-0" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

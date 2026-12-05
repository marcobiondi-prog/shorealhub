"use client";

import { useRef, useState, type ReactNode } from "react";
import { IconMic, IconSend, IconTrash } from "@/components/icons";
import { formatTime } from "@/lib/reel-store";
import { canTranscribe, MAX_VOICE_SECONDS, useRecorder, Waveform, type Recording } from "./voice-message";

/** Spostamenti (in pixel) che annullano o bloccano la registrazione mentre si tiene premuto. */
const CANCEL_DX = 90;
const LOCK_DY = 70;
/** Sotto questa durata il rilascio è un tocco: si mostra come registrare invece di inviare. */
const TAP_SECONDS = 0.4;

/**
 * Barra del messaggio con il vocale come nelle app di chat: tieni premuto il microfono per registrare,
 * rilascia per inviare, scorri a sinistra per annullare, scorri in alto per continuare senza tenere premuto.
 * Da tastiera (Invio o Spazio sul microfono) la registrazione parte già bloccata.
 */
export function VoiceComposer({
  children,
  onRecorded,
  sending,
  ready = false,
}: {
  /** Contenuto della barra quando non si registra (allegati e campo di testo). */
  children: ReactNode;
  onRecorded: (r: Recording) => void;
  sending: boolean;
  /** C'è del testo da inviare: al posto del microfono compare il pulsante Invia. */
  ready?: boolean;
}) {
  const rec = useRecorder(onRecorded);
  const [locked, setLocked] = useState(false);
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [hint, setHint] = useState<string | null>(null);
  const press = useRef<{ x: number; y: number; id: number } | null>(null);
  const active = rec.state !== "idle";

  const reset = () => {
    press.current = null;
    setDrag({ dx: 0, dy: 0 });
  };

  const begin = async (lockedStart: boolean) => {
    setHint(null);
    setLocked(lockedStart);
    const result = await rec.start();
    if (result === "locked") setLocked(true);
  };

  const cancel = () => {
    rec.cancel();
    setLocked(false);
    reset();
  };
  const send = () => {
    rec.send();
    setLocked(false);
    reset();
  };

  const cancelProgress = Math.min(1, Math.max(0, -drag.dx / CANCEL_DX));
  const lockProgress = Math.min(1, Math.max(0, -drag.dy / LOCK_DY));

  return (
    <div className="relative">
      {active && (
        <div className="mb-2 rounded-2xl border border-line-strong bg-card px-3.5 py-2.5 text-[0.875rem] leading-relaxed">
          <span className="mr-2 text-xs font-semibold tracking-[0.06em] text-faint uppercase">Trascrizione</span>
          <span aria-live="polite" className={rec.transcript ? "text-ink" : "text-faint"}>
            {rec.transcript ||
              (canTranscribe()
                ? "Parla: il testo compare qui mentre registri."
                : "La trascrizione non è disponibile in questo browser (usa Chrome, Edge o Safari).")}
          </span>
        </div>
      )}

      <div
        className={`flex min-h-[3.25rem] items-center gap-2 rounded-2xl border bg-field p-1.5 focus-within:border-accent/60 ${
          active ? "border-accent/60 bg-accent/10" : "border-line-strong"
        }`}
      >
        {active ? (
          <>
            {locked ? (
              <button
                type="button"
                onClick={cancel}
                aria-label="Annulla la registrazione"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-muted hover:bg-white/10 hover:text-ink"
              >
                <IconTrash size={19} />
              </button>
            ) : null}
            <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-accent-soft" aria-hidden />
            <span className="w-11 shrink-0 text-[0.9375rem] tabular-nums">{formatTime(Math.floor(rec.elapsed))}</span>
            {locked ? (
              <Waveform levels={rec.levels} />
            ) : (
              <span
                className="flex-1 truncate text-center text-[0.875rem] text-muted"
                style={{ opacity: 1 - cancelProgress * 0.8, transform: `translateX(${drag.dx * 0.5}px)` }}
              >
                ‹ Scorri a sinistra per annullare
              </span>
            )}
            <span className="sr-only" role="status">
              Registrazione in corso, massimo {formatTime(MAX_VOICE_SECONDS)}.
            </span>
          </>
        ) : (
          children
        )}

        {ready && !active ? (
          <button
            type="submit"
            aria-label="Invia"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-white hover:bg-accent-strong/85"
          >
            <IconSend size={18} />
          </button>
        ) : locked && active ? (
          <button
            type="button"
            onClick={send}
            aria-label="Invia il messaggio vocale"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-white hover:bg-accent-strong/85"
          >
            <IconSend size={17} />
          </button>
        ) : (
          <span className="relative shrink-0">
            {active && !locked && (
              // Indicatore del blocco: scorrendo verso l'alto il lucchetto si riempie.
              <span
                aria-hidden
                className="absolute bottom-12 left-1/2 flex h-20 w-9 -translate-x-1/2 flex-col items-center justify-start gap-1 rounded-full border border-line-strong bg-raised pt-2 text-[0.6875rem] text-muted"
              >
                <span className="text-sm">🔒</span>
                <span style={{ opacity: 1 - lockProgress }}>⌃</span>
                <span
                  className="absolute inset-x-1 bottom-1 rounded-full bg-accent/40"
                  style={{ height: `${lockProgress * 100}%` }}
                />
              </span>
            )}
            <button
              type="button"
              aria-label="Messaggio vocale: tieni premuto per registrare, rilascia per inviare"
              title="Tieni premuto per registrare, rilascia per inviare"
              disabled={sending || (active && locked)}
              className={`flex touch-none items-center justify-center rounded-full select-none disabled:opacity-50 ${
                active
                  ? "size-12 bg-accent-strong text-white shadow-lg"
                  : "size-11 rounded-xl text-muted hover:bg-white/10 hover:text-ink"
              }`}
              style={
                active ? { transform: `translate(${Math.min(0, drag.dx)}px, ${Math.min(0, drag.dy)}px)` } : undefined
              }
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                if (e.button !== 0 || active || sending) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                press.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
                void begin(false);
              }}
              onPointerMove={(e) => {
                const p = press.current;
                if (!p || p.id !== e.pointerId || locked) return;
                const dx = e.clientX - p.x;
                const dy = e.clientY - p.y;
                if (dx <= -CANCEL_DX) return cancel();
                if (dy <= -LOCK_DY) {
                  setLocked(true);
                  reset();
                  return;
                }
                setDrag({ dx: Math.min(0, dx), dy: Math.min(0, dy) });
              }}
              onPointerUp={(e) => {
                const p = press.current;
                if (!p || p.id !== e.pointerId) return;
                reset();
                if (locked) return;
                if (rec.state === "recording" && rec.elapsed < TAP_SECONDS) {
                  cancel();
                  setHint("Tieni premuto il microfono per registrare, rilascia per inviare.");
                  return;
                }
                send();
              }}
              onPointerCancel={() => {
                if (!locked && press.current) cancel();
              }}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !active) {
                  e.preventDefault();
                  void begin(true);
                }
              }}
            >
              <IconMic size={active ? 22 : 18} />
            </button>
          </span>
        )}
      </div>

      {(rec.error || sending || rec.state === "starting" || hint) && (
        <p
          role={rec.error ? "alert" : "status"}
          className={`mt-2 text-[0.8125rem] ${rec.error ? "text-danger" : "text-muted"}`}
        >
          {rec.error ??
            (sending ? "Invio del messaggio vocale…" : rec.state === "starting" ? "Attivazione del microfono…" : hint)}
        </p>
      )}
    </div>
  );
}

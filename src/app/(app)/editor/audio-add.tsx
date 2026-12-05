"use client";

import { useEffect, useRef, useState } from "react";
import { IconClose, IconMic, IconUpload } from "@/components/icons";
import type { AudioTrack } from "@/lib/audio-layers";
import { chip } from "./layer-sheet";
import { timecode } from "./use-playback";

/** Formato registrabile dal browser: Opus in WebM (Chrome, Firefox, Edge) oppure AAC in MP4 (Safari). */
function pickMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
}

type Rec = { recorder: MediaRecorder; stream: MediaStream; chunks: Blob[]; startedAt: number };

/**
 * Aggiunta di una traccia audio: voce registrata sopra il video (che scorre in muto) oppure un file.
 * Durante la registrazione la finestra diventa una barra in basso, così il monitor resta in vista.
 */
export function AudioAdd({
  t,
  count,
  onClose,
  onRecordStart,
  onRecordEnd,
  onAdd,
}: {
  t: number;
  /** Tracce audio già presenti, per dare un nome alle registrazioni. */
  count: number;
  onClose: () => void;
  /** Il montaggio parte in muto da qui. */
  onRecordStart: () => void;
  onRecordEnd: () => void;
  /** `recorded`: registrata ora, va messa dove è partita la registrazione. */
  onAdd: (file: Blob, name: string, track: AudioTrack, recorded: boolean) => Promise<void>;
}) {
  const [track, setTrack] = useState<AudioTrack>("voce");
  const [state, setState] = useState<"idle" | "starting" | "recording" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Rec | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state !== "recording") return;
    const id = window.setInterval(() => {
      const r = rec.current;
      if (r) setSeconds((performance.now() - r.startedAt) / 1000);
    }, 200);
    return () => window.clearInterval(id);
  }, [state]);

  // Chiudendo la finestra il microfono si spegne.
  useEffect(
    () => () => {
      const r = rec.current;
      if (r && r.recorder.state !== "inactive") r.recorder.stop();
      r?.stream.getTracks().forEach((x) => x.stop());
    },
    [],
  );

  const start = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Questo browser non può registrare audio.");
      return;
    }
    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      setError(
        (err as DOMException).name === "NotAllowedError"
          ? "Accesso al microfono negato: consentilo dall'icona del lucchetto nella barra degli indirizzi."
          : "Nessun microfono disponibile.",
      );
      setState("idle");
      return;
    }
    const mime = pickMime();
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 96000 } : undefined);
    const r: Rec = { recorder, stream, chunks: [], startedAt: performance.now() };
    recorder.ondataavailable = (e) => e.data.size && r.chunks.push(e.data);
    rec.current = r;
    recorder.start(250);
    setSeconds(0);
    setState("recording");
    onRecordStart();
  };

  const stop = async () => {
    const r = rec.current;
    if (!r) return;
    setState("saving");
    onRecordEnd();
    await new Promise<void>((resolve) => {
      r.recorder.onstop = () => resolve();
      r.recorder.stop();
    });
    r.stream.getTracks().forEach((x) => x.stop());
    rec.current = null;
    const blob = new Blob(r.chunks, { type: r.recorder.mimeType || "audio/webm" });
    await onAdd(blob, `Voce ${count + 1}`, track, true);
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("audio/")) {
      setError("Scegli un file audio (MP3, M4A, WAV…).");
      return;
    }
    setState("saving");
    await onAdd(f, f.name.replace(/\.[^.]+$/, ""), track, false);
  };

  if (state === "recording" || state === "saving")
    return (
      <div
        role="status"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-raised px-4 py-3 shadow-2xl"
      >
        {state === "recording" ? (
          <>
            <span className="size-3 animate-pulse rounded-full bg-[#ff5c5c]" />
            <span className="flex-1 text-sm">
              Registrazione · <span className="tabular-nums">{timecode(seconds)}</span>
            </span>
            <button
              type="button"
              onClick={stop}
              className="min-h-10 rounded-lg bg-[#ff5c5c] px-4 text-sm font-semibold text-white"
            >
              Stop
            </button>
          </>
        ) : (
          <span className="flex-1 text-sm text-muted">Salvataggio dell&apos;audio…</span>
        )}
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Aggiungi audio"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-3 rounded-t-2xl border border-line-strong bg-raised p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[0.9375rem] font-semibold">Aggiungi audio</h2>
          <button
            type="button"
            aria-label="Chiudi"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10"
          >
            <IconClose size={18} />
          </button>
        </div>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Traccia">
          {(
            [
              ["voce", "A2 · Voce fuori campo"],
              ["effetti", "A3 · Effetto sonoro"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={track === id}
              onClick={() => setTrack(id)}
              className={chip(track === id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={start}
          disabled={state === "starting"}
          className="flex min-h-14 items-center gap-3 rounded-xl bg-[#ff5c5c]/15 px-4 text-left hover:bg-[#ff5c5c]/25 disabled:opacity-50"
        >
          <IconMic size={22} />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">Registra dal microfono</span>
            <span className="text-xs text-muted">
              Il video parte da {timecode(t)} senza audio, così parli sopra le immagini
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="flex min-h-14 items-center gap-3 rounded-xl bg-white/5 px-4 text-left hover:bg-white/10"
        >
          <IconUpload size={22} />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">Carica un file audio</span>
            <span className="text-xs text-muted">MP3, M4A, WAV, OGG · parte da {timecode(t)}</span>
          </span>
        </button>
        <input
          ref={file}
          type="file"
          accept="audio/*"
          className="hidden"
          aria-label="File audio"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        {error && <p className="text-[0.8125rem] text-danger">{error}</p>}
      </div>
    </div>
  );
}

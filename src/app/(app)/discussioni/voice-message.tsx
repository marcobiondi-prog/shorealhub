"use client";

import { useEffect, useRef, useState } from "react";
import { IconPause, IconPlay } from "@/components/icons";
import { formatTime } from "@/lib/reel-store";
import { db } from "@/lib/supabase/community";

export const VOICE_BUCKET = "voice";
/** Durata massima di un messaggio vocale, in secondi. */
export const MAX_VOICE_SECONDS = 120;

export type Recording = { blob: Blob; seconds: number };

/** Formato registrabile dal browser: Opus in WebM (Chrome, Firefox, Edge) oppure AAC in MP4 (Safari). */
function pickMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
}

export const voiceExtension = (type: string) =>
  type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : "webm";

type Session = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  timer: number;
  send: boolean;
};

/** Registra dal microfono. `onRecorded` riceve l'audio quando si invia (o allo scadere del tempo massimo). */
export function useRecorder(onRecorded: (r: Recording) => void) {
  const [state, setState] = useState<"idle" | "starting" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  const callback = useRef(onRecorded);
  useEffect(() => {
    callback.current = onRecorded;
  }, [onRecorded]);

  const stop = (send: boolean) => {
    const s = session.current;
    if (!s || s.recorder.state === "inactive") return;
    s.send = send;
    s.recorder.stop();
  };

  const start = async () => {
    if (state !== "idle") return;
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
      const denied = (err as DOMException).name === "NotAllowedError";
      setError(
        denied
          ? "Accesso al microfono negato: consentilo dall'icona del lucchetto nella barra degli indirizzi."
          : "Nessun microfono disponibile.",
      );
      setState("idle");
      return;
    }
    const mime = pickMime();
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
    const s: Session = { recorder, stream, chunks: [], startedAt: performance.now(), timer: 0, send: false };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) s.chunks.push(e.data);
    };
    recorder.onstop = () => {
      window.clearInterval(s.timer);
      s.stream.getTracks().forEach((t) => t.stop());
      session.current = null;
      setState("idle");
      setElapsed(0);
      const seconds = (performance.now() - s.startedAt) / 1000;
      if (!s.send || seconds < 0.5 || s.chunks.length === 0) return;
      const type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
      callback.current({ blob: new Blob(s.chunks, { type }), seconds: Math.min(seconds, MAX_VOICE_SECONDS) });
    };
    s.timer = window.setInterval(() => {
      const t = (performance.now() - s.startedAt) / 1000;
      setElapsed(t);
      if (t >= MAX_VOICE_SECONDS) stop(true);
    }, 200);
    session.current = s;
    recorder.start(250);
    setState("recording");
  };

  // Spegne il microfono se si lascia la pagina durante una registrazione.
  useEffect(
    () => () => {
      const s = session.current;
      if (!s) return;
      s.send = false;
      window.clearInterval(s.timer);
      if (s.recorder.state !== "inactive") s.recorder.stop();
      s.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return { state, elapsed, error, setError, start, send: () => stop(true), cancel: () => stop(false) };
}

const urlCache = new Map<string, { url: string; expires: number }>();

async function signedUrl(path: string) {
  const hit = urlCache.get(path);
  if (hit && hit.expires > Date.now()) return hit.url;
  const { data, error } = await db().storage.from(VOICE_BUCKET).createSignedUrl(path, 3600);
  if (error || !data) throw error ?? new Error("Audio non disponibile");
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + 3500 * 1000 });
  return data.signedUrl;
}

/** Lettore di un messaggio vocale: la durata arriva dal database, perché i file WebM registrati non la riportano. */
export function VoiceMessage({ path, seconds }: { path: string; seconds: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const total = Math.max(seconds, 0.1);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    try {
      if (!a.src) a.src = await signedUrl(path);
      // Le altre note vocali si fermano.
      document.querySelectorAll<HTMLAudioElement>("audio[data-voice]").forEach((x) => x !== a && x.pause());
      await a.play();
    } catch {
      setFailed(true);
    }
  };

  const seek = (t: number) => {
    const a = audio.current;
    if (!a) return;
    setTime(t);
    if (a.src) a.currentTime = t;
  };

  return (
    <div className="flex w-full max-w-[360px] items-center gap-3 rounded-full border border-white/10 bg-card py-1.5 pr-4 pl-1.5">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={playing ? "Metti in pausa il messaggio vocale" : "Ascolta il messaggio vocale"}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-white hover:bg-accent/85"
      >
        {playing ? <IconPause size={14} /> : <IconPlay size={14} />}
      </button>
      <input
        type="range"
        min={0}
        max={total}
        step={0.1}
        value={Math.min(time, total)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Posizione nel messaggio vocale"
        className="h-1 min-w-0 flex-1 accent-accent"
      />
      <span className="w-10 text-right text-[13px] text-muted tabular-nums">
        {failed ? "—" : formatTime(Math.round(playing || time > 0 ? time : total))}
      </span>
      <audio
        ref={audio}
        data-voice
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

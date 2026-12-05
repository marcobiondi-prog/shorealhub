"use client";

import { useEffect, useRef, useState } from "react";
import { IconPause, IconPlay } from "@/components/icons";
import { formatTime } from "@/lib/reel-store";
import { db } from "@/lib/supabase/community";

export const VOICE_BUCKET = "voice";
/** Durata massima di un messaggio vocale, in secondi. */
export const MAX_VOICE_SECONDS = 120;
/** Testo salvato quando non c'è una trascrizione. */
export const VOICE_PLACEHOLDER = "Messaggio vocale";
const LEVELS = 48;

export type Recording = { blob: Blob; seconds: number; transcript: string };

/** Formato registrabile dal browser: Opus in WebM (Chrome, Firefox, Edge) oppure AAC in MP4 (Safari). */
function pickMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
}

export const voiceExtension = (type: string) =>
  type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : "webm";

// Riconoscimento vocale del browser (Chrome, Edge, Safari): gratuito, senza chiavi.
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type Speech = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
function speechConstructor(): (new () => Speech) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
export const canTranscribe = () => !!speechConstructor();

type Session = {
  recorder: MediaRecorder;
  stream: MediaStream;
  audio: AudioContext;
  chunks: Blob[];
  startedAt: number;
  timer: number;
  send: boolean;
  speech: Speech | null;
  finals: string[];
  interim: string;
  speechEnded: Promise<void>;
  recording: boolean;
};

/**
 * Registra dal microfono come un vocale di chat: forma d'onda dal vivo e trascrizione mentre si parla.
 * `onRecorded` riceve audio e testo quando si invia (o allo scadere del tempo massimo).
 */
export function useRecorder(onRecorded: (r: Recording) => void) {
  const [state, setState] = useState<"idle" | "starting" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  /** True se l'utente ha chiesto di fermarsi mentre il microfono si stava ancora attivando. */
  const abortStart = useRef<"send" | "cancel" | null>(null);
  const callback = useRef(onRecorded);
  useEffect(() => {
    callback.current = onRecorded;
  }, [onRecorded]);

  const stop = (send: boolean) => {
    const s = session.current;
    if (!s) {
      if (state === "starting") abortStart.current = send ? "send" : "cancel";
      return;
    }
    if (s.recorder.state === "inactive") return;
    s.send = send;
    s.recording = false;
    s.speech?.stop();
    s.recorder.stop();
  };

  const start = async () => {
    if (state !== "idle") return;
    setError(null);
    setTranscript("");
    setLevels([]);
    abortStart.current = null;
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
    if (abortStart.current === "cancel") {
      stream.getTracks().forEach((t) => t.stop());
      setState("idle");
      return;
    }

    const mime = pickMime();
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    let endSpeech: () => void = () => {};
    const s: Session = {
      recorder,
      stream,
      audio,
      chunks: [],
      startedAt: performance.now(),
      timer: 0,
      send: false,
      speech: null,
      finals: [],
      interim: "",
      speechEnded: new Promise<void>((r) => (endSpeech = r)),
      recording: true,
    };

    const Speech = speechConstructor();
    if (Speech) {
      const sp = new Speech();
      sp.lang = document.documentElement.lang === "it" ? "it-IT" : navigator.language || "it-IT";
      sp.continuous = true;
      sp.interimResults = true;
      sp.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) s.finals.push(r[0].transcript.trim());
          else interim += r[0].transcript;
        }
        s.interim = interim.trim();
        setTranscript([...s.finals, s.interim].filter(Boolean).join(" "));
      };
      sp.onerror = (e) => {
        // Senza permesso o senza rete si rinuncia alla trascrizione, ma la registrazione continua.
        if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "network") s.speech = null;
      };
      sp.onend = () => {
        // Il riconoscimento si ferma da solo dopo una pausa: finché si registra, riparte.
        if (s.recording && s.speech) {
          try {
            sp.start();
            return;
          } catch {
            /* già avviato */
          }
        }
        endSpeech();
      };
      try {
        sp.start();
        s.speech = sp;
      } catch {
        endSpeech();
      }
    } else endSpeech();

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) s.chunks.push(e.data);
    };
    recorder.onstop = async () => {
      window.clearInterval(s.timer);
      s.stream.getTracks().forEach((t) => t.stop());
      void s.audio.close();
      session.current = null;
      const seconds = (performance.now() - s.startedAt) / 1000;
      const type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
      if (s.send && seconds >= 0.5 && s.chunks.length > 0) {
        // Si aspetta un attimo l'ultima frase riconosciuta.
        await Promise.race([s.speechEnded, new Promise((r) => setTimeout(r, 1500))]);
        const text = [...s.finals, s.interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
        callback.current({
          blob: new Blob(s.chunks, { type }),
          seconds: Math.min(seconds, MAX_VOICE_SECONDS),
          transcript: text,
        });
      } else s.speech?.abort();
      setState("idle");
      setElapsed(0);
      setLevels([]);
      setTranscript("");
    };
    s.timer = window.setInterval(() => {
      const t = (performance.now() - s.startedAt) / 1000;
      setElapsed(t);
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += ((v - 128) / 128) ** 2;
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
      setLevels((l) => [...l.slice(-(LEVELS - 1)), level]);
      if (t >= MAX_VOICE_SECONDS) stop(true);
    }, 100);
    session.current = s;
    recorder.start(250);
    setState("recording");
    if (abortStart.current === "send") {
      // Rilasciato prima che il microfono fosse pronto (per esempio durante la richiesta del permesso):
      // la registrazione resta attiva in modalità bloccata.
      abortStart.current = null;
      return "locked" as const;
    }
    return "recording" as const;
  };

  // Spegne il microfono se si lascia la pagina durante una registrazione.
  useEffect(
    () => () => {
      const s = session.current;
      if (!s) return;
      s.send = false;
      s.recording = false;
      window.clearInterval(s.timer);
      s.speech?.abort();
      if (s.recorder.state !== "inactive") s.recorder.stop();
      s.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return {
    state,
    elapsed,
    levels,
    transcript,
    error,
    setError,
    start,
    send: () => stop(true),
    cancel: () => stop(false),
  };
}

/** Forma d'onda dal vivo: un trattino per ogni decimo di secondo, i più recenti a destra. */
export function Waveform({ levels }: { levels: number[] }) {
  const bars = [...Array(Math.max(0, LEVELS - levels.length)).fill(0), ...levels];
  return (
    <span aria-hidden className="flex h-7 min-w-0 flex-1 items-center gap-[2px] overflow-hidden">
      {bars.map((l, i) => (
        <span
          key={i}
          className="w-[0.1875rem] shrink-0 rounded-full bg-accent-soft"
          style={{ height: `${Math.max(12, l * 100)}%` }}
        />
      ))}
    </span>
  );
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

/** Altezze (in %) della forma d'onda disegnata, ricavate dal nome del file: sempre uguali per lo stesso vocale. */
function barsFor(path: string, n = 32) {
  let h = 2166136261;
  for (const c of path) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Array.from({ length: n }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177) + i;
    const r = ((h >>> 0) % 1000) / 1000;
    const envelope = Math.sin(Math.PI * ((i + 0.5) / n)) * 0.5 + 0.5;
    return Math.round(20 + 75 * r * envelope);
  });
}

/** Lettore di un messaggio vocale: la durata arriva dal database, perché i file WebM registrati non la riportano. */
export function VoiceMessage({ path, seconds }: { path: string; seconds: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState(1);
  const total = Math.max(seconds, 0.1);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    try {
      if (!a.src) a.src = await signedUrl(path);
      a.playbackRate = rate;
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

  const progress = Math.min(1, time / total);
  return (
    <div className="flex w-full max-w-[22.5rem] items-center gap-3 rounded-2xl border border-white/10 bg-card p-2 pr-3">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={playing ? "Metti in pausa il messaggio vocale" : "Ascolta il messaggio vocale"}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-white hover:bg-accent-strong/85"
      >
        {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
      </button>
      {/* Forma d'onda (stabile per ogni vocale): la parte ascoltata si colora. Sopra c'è il cursore, invisibile. */}
      <span className="relative flex h-9 min-w-0 flex-1 items-center">
        <span aria-hidden className="flex h-full w-full items-center justify-between gap-[2px]">
          {barsFor(path).map((h, i, all) => (
            <span
              key={i}
              className={`w-[0.1875rem] shrink-0 rounded-full transition-colors ${
                (i + 0.5) / all.length <= progress ? "bg-accent-soft" : "bg-white/25"
              }`}
              style={{ height: `${h}%` }}
            />
          ))}
        </span>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={Math.min(time, total)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Posizione nel messaggio vocale"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="text-[0.8125rem] font-semibold text-ink-soft tabular-nums">
          {failed ? "—" : formatTime(Math.round(playing || time > 0 ? time : total))}
        </span>
        <button
          type="button"
          onClick={() => {
            const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
            setRate(next);
            if (audio.current) audio.current.playbackRate = next;
          }}
          aria-label={`Velocità ${rate}x`}
          className="rounded-md bg-white/10 px-1.5 text-[0.6875rem] font-semibold text-muted tabular-nums hover:bg-white/15"
        >
          {String(rate).replace(".", ",")}×
        </button>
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

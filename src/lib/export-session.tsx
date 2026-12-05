"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconCheck, IconClose, IconDownload, IconFilm, IconShare, IconTrophy } from "@/components/icons";
import type { ExportProgress } from "./export";
import { uploadToDrive, useDrive } from "./google/drive";
import { haptic } from "./haptics";

/**
 * L'esportazione vive a livello di app: si può cambiare pagina mentre il reel si crea.
 * Una barra la ricorda in cima alle altre pagine; alla fine si apre un cassetto con Salva e Condividi.
 */

export type ExportedFile = {
  blob: Blob;
  name: string;
  extension: string;
  width: number;
  height: number;
  duration: number;
};

export type ExportDone = { url: string; name: string; size: number; info: string; file: ExportedFile };

export type ExportJob = {
  /** Nome del reel, per la barra e il cassetto. */
  title: string;
  /** 0-100 mentre si crea; 100 a file pronto. */
  progress: number;
  phase: ExportProgress | null;
  clips: number;
  done: ExportDone | null;
  error: string | null;
  /** Errore di piano o quota (si mostra con il riquadro dei piani). */
  planError: string | null;
};

type Runner = (signal: AbortSignal, onProgress: (p: ExportProgress) => void) => Promise<ExportDone>;

type ExportSession = {
  job: ExportJob | null;
  running: boolean;
  start: (title: string, clips: number, run: Runner) => void;
  cancel: () => void;
  /** Apre di nuovo il cassetto del file pronto. */
  openSheet: () => void;
};

const Ctx = createContext<ExportSession | null>(null);

export function useExportSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useExportSession va usato dentro <ExportSessionProvider>");
  return ctx;
}

export const PHASE_LABEL: Record<ExportProgress["phase"], string> = {
  preparazione: "Preparazione delle clip",
  rendering: "Rendering",
  finalizzazione: "Scrittura del file",
};

export function ExportSessionProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<ExportJob | null>(null);
  const [sheet, setSheet] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const running = !!job && !job.done && !job.error && !job.planError;

  // Il file pronto resta in memoria finché non se ne esporta un altro.
  const doneUrl = job?.done?.url;
  useEffect(() => () => void (doneUrl && URL.revokeObjectURL(doneUrl)), [doneUrl]);

  // Lo schermo non si spegne mentre il reel si crea (sul telefono il browser si fermerebbe).
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let off = false;
    const take = () =>
      void navigator.wakeLock
        .request("screen")
        .then((l) => (off ? void l.release() : (lock = l)))
        .catch(() => {});
    const again = () => document.visibilityState === "visible" && take();
    take();
    document.addEventListener("visibilitychange", again);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", again);
      void lock?.release();
    };
  }, [running]);

  // Chiudendo la scheda durante l'esportazione il browser chiede conferma.
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const start = useCallback((title: string, clips: number, run: Runner) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setSheet(false);
    setJob({ title, progress: 0, phase: null, clips, done: null, error: null, planError: null });
    void run(ctrl.signal, (p) =>
      setJob((j) => (j ? { ...j, phase: p, progress: Math.min(99, Math.round(p.ratio * 100)) } : j)),
    )
      .then((done) => {
        if (ctrl.signal.aborted) return;
        setJob((j) => (j ? { ...j, done, progress: 100, phase: null } : j));
        setSheet(true);
        haptic("success");
      })
      .catch((e: Error) => {
        if (e.name === "AbortError" || ctrl.signal.aborted) return setJob(null);
        setJob((j) =>
          j
            ? {
                ...j,
                phase: null,
                planError: e.name === "PlanError" ? e.message : null,
                error: e.name === "PlanError" ? null : e.message || String(e),
              }
            : j,
        );
      })
      .finally(() => {
        if (abort.current === ctrl) abort.current = null;
      });
  }, []);

  const cancel = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setJob(null);
  }, []);

  const value = useMemo<ExportSession>(
    () => ({ job, running, start, cancel, openSheet: () => setSheet(true) }),
    [job, running, start, cancel],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {sheet && job?.done && <ExportSheet title={job.title} done={job.done} onClose={() => setSheet(false)} />}
    </Ctx.Provider>
  );
}

/** Barra dell'esportazione in corso in cima alle altre pagine (Esporta ha già la sua). */
export function ExportDock() {
  const { job, running, cancel, openSheet } = useExportSession();
  const path = usePathname();
  if (!job || path.startsWith("/esporta") || job.error || job.planError) return null;
  return (
    <div className="sticky top-14 z-20 bg-canvas md:top-0">
      <div className="flex items-center gap-2.5 border-b border-success/30 bg-success/10 px-3 py-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/25 text-[#8fe0b5]">
          {running ? <IconFilm size={18} /> : <IconCheck size={18} />}
        </span>
        <Link href="/esporta" className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.875rem] font-semibold">
            {running ? `Esportazione ${job.progress}%` : "Showreel pronto"}
          </span>
          {running ? (
            <span className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
              <span
                className="block h-full rounded-full bg-success transition-[width]"
                style={{ width: `${job.progress}%` }}
              />
            </span>
          ) : (
            <span className="truncate text-[0.75rem] text-faint">{job.done?.name}</span>
          )}
        </Link>
        {running ? (
          <button
            type="button"
            onClick={cancel}
            className="min-h-11 shrink-0 rounded-xl px-3 text-[0.8125rem] text-muted hover:bg-white/10"
          >
            Annulla
          </button>
        ) : (
          <button
            type="button"
            onClick={openSheet}
            className="min-h-11 shrink-0 rounded-xl bg-accent-strong px-4 text-[0.875rem] font-semibold text-white"
          >
            Apri
          </button>
        )}
      </div>
    </div>
  );
}

/** Cassetto che si apre a file pronto: salva, condividi, Google Drive, pubblica. */
function ExportSheet({ title, done, onClose }: { title: string; done: ExportDone; onClose: () => void }) {
  const drive = useDrive();
  const [driveState, setDriveState] = useState<"idle" | "busy" | "ok" | "error">("idle");
  const [sent, setSent] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const shareFile = useMemo(
    () => new File([done.file.blob], done.name, { type: done.file.blob.type || "video/mp4" }),
    [done],
  );
  const canShare = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [shareFile] });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = () => {
    const a = document.createElement("a");
    a.href = done.url;
    a.download = done.name;
    a.click();
    setNote("Salvato nei download del dispositivo.");
  };
  const share = async () => {
    try {
      await navigator.share({ files: [shareFile], title });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("Condivisione non riuscita: prova con Salva.");
    }
  };
  const toDrive = async () => {
    setDriveState("busy");
    try {
      await uploadToDrive(shareFile, done.name, (s, t) => setSent(t ? Math.round((s / t) * 100) : 0));
      setDriveState("ok");
    } catch {
      setDriveState("error");
    }
  };

  const action =
    "flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.9375rem] font-semibold hover:bg-white/[0.06] disabled:opacity-60";
  const iconBox = "flex size-11 shrink-0 items-center justify-center rounded-xl";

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
        aria-label="Showreel pronto"
        className="relative flex max-h-[90dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-3xl border border-line-strong bg-raised px-4 pt-2 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl md:max-w-[27.5rem] md:rounded-3xl md:pt-5"
      >
        <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-white/20 md:hidden" />
        <div className="flex items-start gap-3 px-1">
          <video
            src={done.url}
            muted
            playsInline
            preload="metadata"
            className="h-16 w-28 shrink-0 rounded-xl bg-black object-cover"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[#8fe0b5]">
              <IconCheck size={15} /> Showreel pronto
            </span>
            <span className="truncate text-[1rem] font-bold">{title}</span>
            <span className="text-[0.75rem] text-faint">
              {done.info} · {(done.size / 1048576).toFixed(1).replace(".", ",")} MB
            </span>
          </div>
          <button
            type="button"
            aria-label="Chiudi"
            onClick={onClose}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-white/10"
          >
            <IconClose size={20} />
          </button>
        </div>

        <div className="flex flex-col">
          <button type="button" onClick={save} className={action}>
            <span className={`${iconBox} bg-accent-strong text-white`}>
              <IconDownload size={22} />
            </span>
            <span className="flex flex-col">
              Salva sul dispositivo
              <span className="text-[0.75rem] font-normal text-faint">{done.name}</span>
            </span>
          </button>
          {canShare && (
            <button type="button" onClick={() => void share()} className={action}>
              <span className={`${iconBox} bg-white/10`}>
                <IconShare size={22} />
              </span>
              <span className="flex flex-col">
                Condividi
                <span className="text-[0.75rem] font-normal text-faint">WhatsApp, Instagram, email, Galleria…</span>
              </span>
            </button>
          )}
          {drive.connected && (
            <button
              type="button"
              onClick={() => void toDrive()}
              disabled={driveState === "busy" || driveState === "ok"}
              className={action}
            >
              <span className={`${iconBox} bg-white/10`}>
                <DriveLogo />
              </span>
              <span className="flex flex-col">
                {driveState === "ok" ? "Salvato su Google Drive" : "Salva su Google Drive"}
                <span className="text-[0.75rem] font-normal text-faint">
                  {driveState === "busy"
                    ? `Caricamento ${sent}%`
                    : driveState === "error"
                      ? "Non riuscito: riprova"
                      : "Nella cartella «Reelhub»"}
                </span>
              </span>
            </button>
          )}
          <Link href="/esporta#pubblica" onClick={onClose} className={action}>
            <span className={`${iconBox} bg-white/10`}>
              <IconTrophy size={22} />
            </span>
            <span className="flex flex-col">
              Pubblica in classifica
              <span className="text-[0.75rem] font-normal text-faint">Fallo vedere alla community</span>
            </span>
          </Link>
        </div>
        {note && (
          <p role="status" className="px-2 text-[0.8125rem] text-muted">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}

function DriveLogo() {
  return (
    <svg viewBox="0 0 87.3 78" width="22" height="20" aria-hidden="true">
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44A9.06 9.06 0 0 0 0 53h27.5z" fill="#00ac47" />
      <path
        d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"
        fill="#ea4335"
      />
      <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

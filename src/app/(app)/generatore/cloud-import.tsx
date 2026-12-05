"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { IconArrowLeft, IconCheck } from "@/components/icons";
import { driveToken, onConnectResult, openConnectWindow, recheckDrive, useDrive } from "@/lib/google/drive";
import { pickersConfigured, pickFromDrive, pickFromPhotos, PhotosPermissionError } from "@/lib/google/pickers";
import { formatTime } from "@/lib/reel-store";

/** Lavoro in corso nel cassetto: scarica i file scelti e li restituisce (poi si caricano come clip). */
export type ImportJob = (progress: (t: string) => void, signal: AbortSignal) => Promise<File[]>;

/* Richiesta di aprire il cassetto da fuori (ritorno da Vimeo). */
let request: { view: "menu" | "vimeo"; n: number } | null = null;
const listeners = new Set<() => void>();
export function requestImport(view: "menu" | "vimeo") {
  request = { view, n: (request?.n ?? 0) + 1 };
  listeners.forEach((l) => l());
}
export function useImportRequest() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => request,
    () => null,
  );
}

export const rowClass =
  "flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white/[0.06] disabled:opacity-60 disabled:hover:bg-transparent";
export const iconBoxClass = "flex size-11 shrink-0 items-center justify-center rounded-xl";

export function Row({
  icon,
  title,
  text,
  onClick,
  disabled,
  tail,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick?: () => void;
  disabled?: boolean;
  tail?: ReactNode;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={rowClass}>
      <span className={`${iconBoxClass} bg-white/10`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.9375rem] font-semibold">{title}</span>
        <span className="text-[0.8125rem] leading-snug text-muted">{text}</span>
      </span>
      {tail}
    </button>
  );
}

const Pill = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 rounded-full bg-accent/20 px-2.5 py-1 text-[0.75rem] font-semibold text-accent">
    {children}
  </span>
);

/** Google Drive e Google Foto. */
export function GoogleRows({
  live,
  run,
  onNote,
}: {
  live: boolean;
  run: (job: ImportJob) => void;
  onNote: (n: { ok: boolean; text: string; reconnect?: boolean } | null) => void;
}) {
  const drive = useDrive();
  useEffect(() => {
    if (live) void driveToken();
    return onConnectResult((r) => {
      void recheckDrive();
      onNote(
        r === "collegato"
          ? { ok: true, text: "Account Google collegato: ora scegli da Drive o da Foto." }
          : { ok: false, text: "Collegamento a Google non riuscito: riprova." },
      );
    });
  }, [live, onNote]);

  const ready = live && pickersConfigured && drive.configured;
  const connected = drive.connected === true;
  const connect = () => openConnectWindow({ next: "/generatore" });
  const note = !live
    ? "Disponibile quando Supabase è configurato"
    : !ready
      ? "Non ancora configurato"
      : connected
        ? null
        : "Collega il tuo account Google";

  return (
    <>
      <Row
        icon={<DriveGlyph />}
        title="Google Drive"
        text={note ?? "Scegli video e foto dal tuo Drive"}
        disabled={!ready}
        tail={ready && !connected ? <Pill>Collega</Pill> : undefined}
        onClick={() => (connected ? run((p) => pickFromDrive(p)) : connect())}
      />
      <Row
        icon={<PhotosGlyph />}
        title="Google Foto"
        text={note ?? "Scegli dalla tua libreria di Google Foto"}
        disabled={!ready}
        tail={ready && !connected ? <Pill>Collega</Pill> : undefined}
        onClick={() => {
          if (!connected) return connect();
          // La finestra si apre subito al tocco (altrimenti il browser la blocca), poi va alla pagina di Google.
          const win = window.open("", "_blank");
          run(async (p, signal) => {
            try {
              return await pickFromPhotos(win, p, signal);
            } catch (e) {
              win?.close();
              if (e instanceof PhotosPermissionError) {
                onNote({
                  ok: false,
                  reconnect: true,
                  text: "Per Google Foto serve un permesso in più: Google mostrerà un avviso perché l'app non è ancora verificata. Tocca Avanzate e poi Apri.",
                });
                return [];
              }
              throw e;
            }
          });
        }}
      />
    </>
  );
}

/* ---------- Vimeo ---------- */

type VimeoVideo = {
  id: string;
  name: string;
  link: string;
  duration: number;
  thumb: string | null;
  downloadable: boolean;
};
type VimeoList =
  | { state: "loading" }
  | { state: "error" }
  | { state: "off"; configured: boolean }
  | { state: "on"; videos: VimeoVideo[]; more: boolean; page: number };

export function VimeoRow({ onOpen }: { onOpen: () => void }) {
  return (
    <Row
      icon={
        <span className="flex size-6 items-center justify-center rounded-md bg-[#17d5ff] text-[0.8125rem] font-black text-black">
          v
        </span>
      }
      title="Vimeo"
      text="I tuoi video: come clip o come riferimento"
      onClick={onOpen}
      tail={<span className="text-faint">›</span>}
    />
  );
}

export function VimeoPanel({
  live,
  onBack,
  run,
  addLinks,
}: {
  live: boolean;
  onBack: () => void;
  run: (job: ImportJob) => void;
  addLinks: (links: string[]) => number;
}) {
  const [list, setList] = useState<VimeoList>({ state: "loading" });
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);

  const load = (page: number) =>
    fetch(`/api/vimeo/videos?page=${page}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { configured?: boolean; connected?: boolean; videos?: VimeoVideo[]; more?: boolean }) =>
        setList((prev) =>
          !d.connected
            ? { state: "off", configured: d.configured !== false }
            : {
                state: "on",
                page,
                more: !!d.more,
                videos: [...(prev.state === "on" && page > 1 ? prev.videos : []), ...(d.videos ?? [])],
              },
        ),
      )
      .catch(() => setList({ state: "error" }));
  useEffect(() => {
    void load(1);
  }, []);

  const videos = list.state === "on" ? list.videos : [];
  const chosen = videos.filter((v) => picked.includes(v.id));
  const asClips = chosen.filter((v) => v.downloadable);
  const anyDownloadable = videos.some((v) => v.downloadable);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Indietro"
          className="-ml-1 flex size-9 items-center justify-center rounded-full hover:bg-white/10"
        >
          <IconArrowLeft size={18} />
        </button>
        <h3 className="flex-1 text-[1rem] font-semibold">I tuoi video su Vimeo</h3>
        {list.state === "on" && (
          <button
            type="button"
            className="text-[0.8125rem] text-muted underline-offset-2 hover:underline"
            onClick={async () => {
              await fetch("/api/vimeo/disconnect", { method: "POST" });
              setPicked([]);
              setList({ state: "off", configured: true });
            }}
          >
            Scollega
          </button>
        )}
      </div>

      {list.state === "loading" && <p className="px-1 text-sm text-faint">Carico i tuoi video…</p>}
      {list.state === "error" && <p className="px-1 text-sm text-[#f5b2a6]">Vimeo non risponde: riprova tra poco.</p>}
      {list.state === "off" && (
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-white/[0.04] p-4">
          <p className="text-sm leading-relaxed text-muted">
            {list.configured
              ? "Collega il tuo account Vimeo: vedrai qui i tuoi video. Con un piano Vimeo a pagamento si importano come clip, altrimenti come riferimento con anteprima e link."
              : "Vimeo non è ancora configurato su Reelhub."}
          </p>
          {list.configured && (
            <a
              href="/api/vimeo/connect"
              className="inline-flex h-11 items-center rounded-xl bg-[#17d5ff] px-4 text-[0.9375rem] font-semibold text-black"
            >
              Collega Vimeo
            </a>
          )}
        </div>
      )}
      {list.state === "on" && videos.length === 0 && (
        <p className="px-1 text-sm text-faint">Nel tuo account Vimeo non ci sono video.</p>
      )}
      {list.state === "on" && videos.length > 0 && (
        <>
          {!anyDownloadable && (
            <p className="px-1 text-[0.8125rem] leading-snug text-muted">
              Il tuo piano Vimeo non permette di scaricare i video: puoi aggiungerli come riferimento.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {videos.map((v) => {
              const on = picked.includes(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== v.id) : [...p, v.id]))}
                  className={`relative flex flex-col overflow-hidden rounded-xl border-2 bg-card text-left ${on ? "border-accent" : "border-transparent"}`}
                >
                  <span className="relative block aspect-video bg-black">
                    {v.thumb && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={v.thumb} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    )}
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums">
                      {formatTime(v.duration)}
                    </span>
                    {on && (
                      <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-accent">
                        <IconCheck size={14} />
                      </span>
                    )}
                  </span>
                  <span className="flex flex-col gap-0.5 px-2.5 py-2">
                    <span className="line-clamp-2 text-[0.8125rem] leading-snug font-semibold">{v.name}</span>
                    <span className="text-[0.6875rem] text-faint">
                      {v.downloadable ? "Clip o riferimento" : "Solo riferimento"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {list.more && <Button onClick={() => void load(list.page + 1)}>Mostra altri video</Button>}
          {note && (
            <p role="status" className="px-1 text-[0.8125rem] text-[#8de0a8]">
              {note}
            </p>
          )}
          <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-raised px-4 pt-3 max-md:flex-col">
            <Button
              className="flex-1"
              disabled={!chosen.length}
              onClick={() => {
                const n = addLinks(chosen.map((v) => v.link));
                setPicked([]);
                setNote(
                  n
                    ? `${n === 1 ? "1 video aggiunto" : `${n} video aggiunti`} ai Lavori dai social.`
                    : "Erano già nei Lavori dai social.",
                );
              }}
            >
              Aggiungi come riferimento
            </Button>
            {anyDownloadable && (
              <Button
                variant="primary"
                className="flex-1"
                disabled={!live || !asClips.length}
                onClick={() =>
                  run(async (progress, signal) => {
                    const files: File[] = [];
                    for (const [i, v] of asClips.entries()) {
                      if (signal.aborted) break;
                      progress(`Scarico da Vimeo ${i + 1} di ${asClips.length}: ${v.name}`);
                      const r = await fetch(`/api/vimeo/file?id=${v.id}`, { signal });
                      if (!r.ok) throw new Error(`Download di «${v.name}» non riuscito.`);
                      const blob = await r.blob();
                      const name = decodeURIComponent(r.headers.get("x-name") ?? `${v.name}.mp4`);
                      files.push(new File([blob], name, { type: "video/mp4" }));
                    }
                    return files;
                  })
                }
              >
                Importa {asClips.length || ""} come clip
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function DriveGlyph() {
  return (
    <svg viewBox="0 0 87.3 78" className="h-5 w-6" aria-hidden="true">
      <path d="M6.6 66.85l3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="M43.65 25L29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5A9.06 9.06 0 000 53h27.5z" fill="#00ac47" />
      <path
        d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"
        fill="#ea4335"
      />
      <path d="M43.65 25L57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path
        d="M73.4 26.5L60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

/** Girandola a quattro colori, nello stile di Google Foto. */
function PhotosGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
      <path d="M12 12V3.5a4.25 4.25 0 0 1 0 8.5z" fill="#ea4335" />
      <path d="M12 12h8.5a4.25 4.25 0 0 1-8.5 0z" fill="#4285f4" />
      <path d="M12 12v8.5a4.25 4.25 0 0 1 0-8.5z" fill="#34a853" />
      <path d="M12 12H3.5a4.25 4.25 0 0 1 8.5 0z" fill="#fbbc04" />
    </svg>
  );
}

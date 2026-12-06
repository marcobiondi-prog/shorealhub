"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  disconnectDrive,
  onConnectResult,
  recheckDrive,
  refreshDrive,
  setDriveUploadsWanted,
  useDrive,
  useDriveUploads,
} from "@/lib/google/drive";
import { filesToMove, moveFilesToDrive, type MoveProgress } from "@/lib/supabase/clips";
import { DriveAccountSheet } from "./drive-account-sheet";
import type { Me } from "@/lib/me";
import { formatBytes, refreshStorage, useStorageUsage } from "@/lib/storage-usage";

const NOTICES: Record<string, { text: string; ok?: boolean }> = {
  collegato: {
    text: "Google Drive collegato: i nuovi file andranno nella cartella «Reelhub» del tuo Drive.",
    ok: true,
  },
  annullato: { text: "Collegamento annullato." },
  "permesso-mancante": { text: "Serve il permesso di salvare i file su Drive: riprova e lascia la casella spuntata." },
  "non-configurato": { text: "Google Drive non è ancora attivo su questo sito (manca la configurazione)." },
  errore: { text: "Collegamento non riuscito: riprova tra poco." },
  "errore-stato": {
    text: "Collegamento non riuscito: il ritorno da Google non è arrivato nella stessa app. Riprova da Chrome invece che dall'app installata.",
  },
  "errore-sessione": { text: "Collegamento non riuscito: la sessione di Reelhub è scaduta. Esci, rientra e riprova." },
  "errore-chiavi": { text: "Collegamento non riuscito: le chiavi Google del sito non sono valide (Client secret)." },
  "errore-rinnovo": { text: "Collegamento non riuscito: Google non ha dato il permesso duraturo. Riprova." },
};

/** Archivio dei file: Google Drive dell'utente al posto dello spazio di Supabase. */
export function DriveSetting({ me, demo }: { me: Me; demo?: boolean }) {
  const ownerId = me.id;
  const [choosing, setChoosing] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const drive = useDrive();
  const uploads = useDriveUploads();
  const usage = useStorageUsage();
  const [notice, setNotice] = useState<{ text: string; ok?: boolean } | null>(null);
  const [pending, setPending] = useState<number | null>(demo ? 0 : null);
  const [move, setMove] = useState<MoveProgress | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = params.get("drive");
    if (key) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- messaggio di ritorno da Google, letto una volta
      setNotice(NOTICES[key] ?? NOTICES.errore);
      params.delete("drive");
      const q = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (q ? `?${q}` : ""));
    }
    void refreshDrive();
  }, []);

  // Esito dalla finestra di Google; se il messaggio non arriva, si ricontrolla al ritorno sulla pagina.
  useEffect(() => {
    if (!waiting) return;
    const stop = onConnectResult((result) => {
      setWaiting(false);
      setNotice(NOTICES[result] ?? NOTICES.errore);
      void recheckDrive();
    });
    const onFocus = () => void recheckDrive();
    window.addEventListener("focus", onFocus);
    return () => {
      stop();
      window.removeEventListener("focus", onFocus);
    };
  }, [waiting]);

  useEffect(() => {
    if (waiting && drive.connected) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- il collegamento è arrivato dalla finestra di Google
      setWaiting(false);
      setNotice(NOTICES.collegato);
    }
  }, [waiting, drive.connected]);

  useEffect(() => {
    if (drive.connected !== true || demo) return;
    let live = true;
    filesToMove(ownerId)
      .then((f) => live && setPending(f.clips.length + f.projects.length))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [drive.connected, ownerId, demo]);

  const moveAll = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const r = await moveFilesToDrive(ownerId, setMove);
      setPending(r.failed);
      void refreshStorage(ownerId);
      void refreshDrive();
      setNotice(
        r.failed
          ? {
              text: `Spostati ${r.moved} file su ${r.total}. Quelli rimasti sono ancora su Reelhub: riprova più tardi.`,
            }
          : {
              text: `Fatto: ${r.moved} file spostati su Google Drive. Ricarica le pagine aperte per usarli.`,
              ok: true,
            },
      );
    } catch {
      setNotice({ text: "Spostamento non riuscito: controlla la connessione e riprova." });
    } finally {
      setMove(null);
      setBusy(false);
    }
  };

  const quota = drive.quota;
  const ratio = quota?.limit ? Math.min(1, quota.usage / quota.limit) : 0;

  return (
    <Card className="flex max-w-2xl flex-col gap-4 p-6 max-md:p-4 lg:max-w-none qhd:h-full qhd:gap-6 qhd:p-8">
      <div className="flex items-start justify-between gap-4 qhd:border-b qhd:border-line qhd:pb-5">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Archivio dei file</span>
          <span className="text-sm text-muted">
            {drive.connected
              ? "Clip, foto e musica si salvano nel tuo Google Drive, nella cartella «Reelhub». Copertine e reel pubblicati restano su Reelhub."
              : "Collega il tuo Google Drive: clip, foto e musica useranno il tuo spazio Google invece dello spazio gratuito di Reelhub."}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-4">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              drive.connected ? "bg-[#1f6f4a]/40 text-[#8fe0b5]" : "bg-white/10 text-muted"
            }`}
          >
            {drive.connected === null ? "…" : drive.connected ? "Collegato" : "Non collegato"}
          </span>
          <DriveIcon className={`mr-2 h-12 w-[3.375rem] ${drive.connected ? "" : "opacity-60 grayscale"}`} />
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${notice.ok ? "bg-accent/20 text-white" : "bg-white/10 text-ink"}`}
        >
          {notice.text}
        </p>
      )}

      {drive.connected ? (
        <>
          {quota && (
            <div className="flex flex-col gap-1.5 qhd:rounded-xl qhd:border qhd:border-line qhd:bg-white/[0.025] qhd:p-4">
              <div className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
                <span className="text-muted">Spazio Google (Drive, Gmail, Foto)</span>
                <span className="font-semibold tabular-nums">
                  {formatBytes(quota.usage)}
                  {quota.limit ? ` di ${formatBytes(quota.limit)}` : ""}
                </span>
              </div>
              {quota.limit && (
                <div
                  role="progressbar"
                  aria-label="Spazio Google usato"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(ratio * 100)}
                  className="h-1.5 overflow-hidden rounded-full bg-white/10"
                >
                  <div
                    className={`h-full rounded-full ${ratio >= 0.95 ? "bg-[#f29a8a]" : ratio >= 0.8 ? "bg-[#f2c46d]" : "bg-accent"}`}
                    style={{ width: `${Math.max(1, Math.round(ratio * 100))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          <label className="flex items-center justify-between gap-4">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Carica i nuovi file su Google Drive</span>
              <span className="text-xs text-faint">Scelta di questo dispositivo.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={uploads}
              aria-label="Carica i nuovi file su Google Drive"
              onClick={() => setDriveUploadsWanted(!uploads)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${uploads ? "bg-accent" : "bg-white/15"}`}
            >
              <span
                className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${uploads ? "translate-x-5" : ""}`}
              />
            </button>
          </label>

          <div className="flex flex-col gap-2 border-t border-line pt-4 qhd:flex-1 qhd:border-t-0 qhd:pt-0">
            <div className="flex flex-col gap-1 qhd:rounded-xl qhd:border qhd:border-line qhd:bg-white/[0.025] qhd:p-4">
              <span className="text-sm font-medium">File ancora su Reelhub</span>
              <span className="text-xs text-faint">
                {pending === null
                  ? "Controllo…"
                  : pending === 0
                    ? "Nessuno: tutti i file sono già su Google Drive."
                    : `${pending} file${usage ? ` · ${formatBytes(usage.bytes)} usati su Reelhub` : ""}. Spostali per liberare spazio.`}
              </span>
            </div>
            {move && (
              <div className="flex flex-col gap-1">
                <div
                  role="progressbar"
                  aria-label="Spostamento su Google Drive"
                  aria-valuemin={0}
                  aria-valuemax={move.total}
                  aria-valuenow={move.done}
                  className="h-1.5 overflow-hidden rounded-full bg-white/10"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width]"
                    style={{ width: `${move.total ? (move.done / move.total) * 100 : 0}%` }}
                  />
                </div>
                <span className="truncate text-xs text-muted">
                  {move.done} di {move.total}
                  {move.name ? ` · ${move.name}` : ""}
                </span>
              </div>
            )}
            <div className="flex flex-wrap gap-2 qhd:mt-auto qhd:pt-3">
              <Button variant="primary" disabled={busy || !pending} onClick={moveAll}>
                {busy ? "Spostamento…" : "Sposta i file su Google Drive"}
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  await disconnectDrive();
                  setNotice({
                    text: "Google Drive scollegato. I file già spostati restano nel tuo Drive, ma l'app non può leggerli finché non lo ricolleghi.",
                  });
                }}
              >
                Scollega
              </Button>
            </div>
          </div>
        </>
      ) : drive.connected === false ? (
        drive.configured ? (
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-[0.625rem] bg-white px-4 text-sm font-semibold text-[#1f1f1f]"
          >
            <DriveIcon /> Collega Google Drive
          </button>
        ) : (
          <p className="text-sm text-faint">
            {demo
              ? "Nella versione di prova il Drive non si collega."
              : "Il collegamento a Google Drive non è ancora configurato su questo sito."}
          </p>
        )
      ) : null}
      {choosing && (
        <DriveAccountSheet
          me={me}
          onClose={() => setChoosing(false)}
          onOpened={() => {
            setChoosing(false);
            setWaiting(true);
            setNotice({ text: "Completa il collegamento nella finestra di Google: poi torna qui." });
          }}
        />
      )}
    </Card>
  );
}

function DriveIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden>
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

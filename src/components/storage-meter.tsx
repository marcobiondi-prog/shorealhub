"use client";

import Link from "next/link";
import { useEffect } from "react";
import { refreshDrive, useDrive, useDriveUploads } from "@/lib/google/drive";

let driveChecked = false;
import { formatBytes, STORAGE_QUOTA, useStorageUsage } from "@/lib/storage-usage";

/**
 * Spazio di archiviazione usato dai tuoi file (clip, foto, musica, audio, reel pubblicati) sul totale gratuito.
 * `nav`: versione per la barra laterale scura; altrimenti la versione per le pagine.
 */
export function StorageMeter({ variant = "page", className = "" }: { variant?: "page" | "nav"; className?: string }) {
  const usage = useStorageUsage();
  const drive = useDrive();
  const wanted = useDriveUploads();
  const onDrive = !!drive.connected && wanted;
  // Una volta per visita: si chiede se Drive è collegato e quanto spazio ha.
  useEffect(() => {
    if (driveChecked) return;
    driveChecked = true;
    void refreshDrive();
  }, []);
  const nav = variant === "nav";

  // Con Drive collegato lo spazio che conta è quello di Google; Reelhub tiene solo i file caricati prima.
  const used = onDrive ? (drive.quota?.usage ?? null) : (usage?.bytes ?? null);
  const total = onDrive ? (drive.quota?.limit ?? null) : STORAGE_QUOTA;
  const ratio = used !== null && total ? Math.min(1, used / total) : 0;
  const pct = Math.round(ratio * 100);
  const tone = ratio >= 0.95 ? "bg-[#f29a8a]" : ratio >= 0.8 ? "bg-[#f2c46d]" : "bg-accent";
  const label =
    used === null ? "Calcolo…" : total ? `${formatBytes(used)} di ${formatBytes(total)}` : `${formatBytes(used)} usati`;
  const note = onDrive
    ? ratio >= 0.95
      ? "Google Drive quasi pieno: libera spazio su Drive."
      : "I nuovi file vanno nella cartella «Reelhub» del tuo Drive."
    : ratio >= 0.95
      ? "Spazio quasi esaurito: elimina qualche clip o collega Google Drive."
      : ratio >= 0.8
        ? "Spazio in esaurimento: collega Google Drive per usare il tuo spazio."
        : usage?.demo
          ? "Valore di esempio."
          : `${usage?.files ?? 0} file salvati su Reelhub.`;
  const title = onDrive
    ? nav
      ? "Google Drive"
      : "Spazio su Google Drive"
    : nav
      ? "Spazio usato"
      : "Spazio di archiviazione";
  const link = `text-xs hover:underline ${nav ? "text-nav-text" : "text-faint"}`;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`} title={note}>
      <div className={`flex items-center justify-between gap-2 ${nav ? "text-[0.75rem]" : "text-[0.8125rem]"}`}>
        <span className={`flex min-w-0 items-center gap-2 truncate ${nav ? "text-nav-text" : "text-muted"}`}>
          {onDrive && <DriveMark />}
          {title}
        </span>
        <span className={`shrink-0 whitespace-nowrap tabular-nums ${nav ? "text-white/90" : "font-semibold text-ink"}`}>
          {label}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%: ${label}`}
        className={`h-1.5 overflow-hidden rounded-full ${nav ? "bg-white/15" : "bg-white/10"}`}
      >
        <div
          className={`h-full rounded-full ${tone} transition-[width] duration-500`}
          style={{ width: `${Math.max(pct, used !== null ? 1 : 0)}%` }}
        />
      </div>
      {!nav && <span className="text-xs text-faint">{note}</span>}
      {onDrive
        ? !!usage?.bytes && (
            <Link href="/profilo" className={`flex items-baseline justify-between gap-2 ${link}`}>
              <span className="truncate">{nav ? "Su Reelhub" : "File precedenti su Reelhub"}</span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">{formatBytes(usage.bytes)}</span>
            </Link>
          )
        : drive.connected === false &&
          !usage?.demo && (
            <Link href="/profilo" className={`flex items-center gap-1.5 ${link}`}>
              <DriveMark off />
              <span className="truncate">Google Drive non collegato ·</span>
              <span className="shrink-0 font-semibold underline">Collega</span>
            </Link>
          )}
    </div>
  );
}

/** Logo di Google Drive in piccolo. */
function DriveMark({ off = false }: { off?: boolean }) {
  return (
    <svg
      viewBox="0 0 87.3 78"
      width="20"
      height="18"
      style={{ width: "1.25rem", height: "1.125rem" }}
      aria-hidden="true"
      className={`shrink-0 ${off ? "opacity-60 grayscale" : ""}`}
    >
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

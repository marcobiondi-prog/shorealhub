"use client";

import Link from "next/link";
import { useDrive } from "@/lib/google/drive";
import { formatBytes, STORAGE_QUOTA, useStorageUsage } from "@/lib/storage-usage";

/**
 * Spazio di archiviazione usato dai tuoi file (clip, foto, musica, audio, reel pubblicati) sul totale gratuito.
 * `nav`: versione per la barra laterale scura; altrimenti la versione per le pagine.
 */
export function StorageMeter({ variant = "page", className = "" }: { variant?: "page" | "nav"; className?: string }) {
  const usage = useStorageUsage();
  const ratio = usage ? Math.min(1, usage.bytes / STORAGE_QUOTA) : 0;
  const pct = Math.round(ratio * 100);
  const tone = ratio >= 0.95 ? "bg-[#f29a8a]" : ratio >= 0.8 ? "bg-[#f2c46d]" : "bg-accent";
  const label = usage ? `${formatBytes(usage.bytes)} di ${formatBytes(STORAGE_QUOTA)}` : "Calcolo…";
  const note =
    ratio >= 0.95
      ? "Spazio quasi esaurito: elimina qualche clip per caricarne altre."
      : ratio >= 0.8
        ? "Spazio in esaurimento."
        : usage?.demo
          ? "Valore di esempio."
          : `${usage?.files ?? 0} file salvati.`;
  const nav = variant === "nav";
  const drive = useDrive();

  return (
    <div className={`flex flex-col gap-1.5 ${className}`} title={note}>
      <div className={`flex items-baseline justify-between gap-2 ${nav ? "text-[12px]" : "text-[13px]"}`}>
        <span className={`truncate ${nav ? "text-nav-text" : "text-muted"}`}>
          {nav ? "Spazio usato" : "Spazio di archiviazione"}
        </span>
        <span className={`shrink-0 whitespace-nowrap tabular-nums ${nav ? "text-white/90" : "font-semibold text-ink"}`}>
          {label}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Spazio di archiviazione usato"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%: ${label}`}
        className={`h-1.5 overflow-hidden rounded-full ${nav ? "bg-white/15" : "bg-white/10"}`}
      >
        <div
          className={`h-full rounded-full ${tone} transition-[width] duration-500`}
          style={{ width: `${Math.max(pct, usage ? 1 : 0)}%` }}
        />
      </div>
      {!nav && <span className="text-xs text-faint">{note}</span>}
      {drive.connected && (
        <Link
          href="/profilo"
          title="I nuovi file vanno nel tuo Google Drive"
          className={`flex items-baseline justify-between gap-2 text-xs hover:underline ${nav ? "text-nav-text" : "text-faint"}`}
        >
          <span className="truncate">Google Drive</span>
          {drive.quota && (
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              {formatBytes(drive.quota.usage)}
              {drive.quota.limit ? ` di ${formatBytes(drive.quota.limit)}` : ""}
            </span>
          )}
        </Link>
      )}
    </div>
  );
}

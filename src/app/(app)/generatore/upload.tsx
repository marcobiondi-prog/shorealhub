"use client";

import { useRef } from "react";
import { Button } from "@/components/ui";
import { IconUpload } from "@/components/icons";
import { uploadPercent, useReel } from "@/lib/reel-store";
import { PHOTO_TYPES } from "@/lib/photo-video";

const ACCEPT = `video/mp4,video/quicktime,video/webm,video/x-matroska,${PHOTO_TYPES.join(",")}`;

/** Pulsante "Carica clip": in modalità demo è disattivato. */
export function UploadButton({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  const input = useRef<HTMLInputElement>(null);
  const { mode, loading, uploading, uploadProgress, uploadFiles } = useReel();
  const live = mode === "live";

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) await uploadFiles(files);
        }}
      />
      <Button
        variant={variant}
        disabled={!live || loading || uploading > 0}
        title={live ? undefined : "Disponibile quando Supabase è configurato"}
        onClick={() => input.current?.click()}
      >
        <IconUpload size={16} />
        {uploading > 0
          ? `Caricamento${uploadProgress ? ` ${Math.round(uploadPercent(uploadProgress) * 100)}%` : ""}…`
          : "Carica clip o foto"}
      </Button>
    </>
  );
}

const mb = (n: number) => (n / 1048576).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Barra di avanzamento del caricamento: file corrente, fase e percentuale complessiva. */
export function UploadProgressBar() {
  const { uploadProgress: u } = useReel();
  if (!u) return null;
  const pct = Math.round(uploadPercent(u) * 100);
  const step = u.step;
  const detail =
    step.stage === "photo"
      ? `Foto in video con movimento lento: ${Math.round(step.progress * 100)}%`
      : step.stage === "compress"
        ? `Compressione nel browser (il video supera i 50 MB): ${Math.round(step.progress * 100)}%`
        : step.stage === "analyze"
          ? "Analisi dei fotogrammi…"
          : `Invio: ${mb(step.sent)} di ${mb(step.total)} MB`;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-accent/30 bg-accent/[0.07] px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">
          <span className="text-muted">{u.count > 1 ? `Clip ${u.index + 1} di ${u.count} · ` : "Caricamento di "}</span>
          <strong className="font-semibold">{u.name}</strong>
        </span>
        <span className="font-semibold tabular-nums">{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Caricamento delle clip"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%: ${detail}`}
        className="h-2 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted tabular-nums">{detail}</span>
    </div>
  );
}

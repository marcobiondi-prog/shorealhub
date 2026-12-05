"use client";

import { IconClose, IconFile, IconPlay } from "@/components/icons";
import { formatSize, type Attachment } from "@/lib/chat-extras";
import { showcaseUrl } from "@/lib/supabase/community";

export type Pending = { file: File; kind: "image" | "video" | "doc"; url: string | null };

export function pendingFrom(file: File, doc: boolean): Pending {
  const kind = doc
    ? "doc"
    : file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("image/")
        ? "image"
        : "doc";
  return { file, kind, url: kind === "doc" ? null : URL.createObjectURL(file) };
}

/** Anteprima del file scelto, sopra la barra di scrittura. */
export function PendingAttachment({
  pending,
  progress,
  onRemove,
}: {
  pending: Pending;
  progress: number | null;
  onRemove: () => void;
}) {
  return (
    <div className="mb-2 flex items-center gap-3 rounded-2xl border border-line-strong bg-card p-2 pr-3">
      <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-raised">
        {pending.kind === "image" && pending.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- anteprima locale (blob:)
          <img src={pending.url} alt="" className="size-full object-cover" />
        ) : pending.kind === "video" && pending.url ? (
          <>
            <video src={pending.url} muted playsInline preload="metadata" className="size-full object-cover" />
            <IconPlay size={14} className="absolute" />
          </>
        ) : (
          <IconFile size={22} className="text-accent-soft" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[0.875rem] font-semibold">{pending.file.name}</span>
        {progress === null ? (
          <span className="text-[0.75rem] text-faint">
            {pending.kind === "image" ? "Foto" : pending.kind === "video" ? "Video" : "Documento"} ·{" "}
            {formatSize(pending.file.size)}
          </span>
        ) : (
          <span
            className="h-1.5 overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuenow={Math.round(progress * 100)}
          >
            <span
              className="block h-full bg-accent transition-[width]"
              style={{ width: `${Math.max(4, progress * 100)}%` }}
            />
          </span>
        )}
      </span>
      {progress === null && (
        <button
          type="button"
          aria-label="Togli l'allegato"
          onClick={onRemove}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-white/10"
        >
          <IconClose size={18} />
        </button>
      )}
    </div>
  );
}

/** Allegato dentro un messaggio. */
export function AttachmentView({ att }: { att: Attachment }) {
  if (att.kind === "image") {
    const src = showcaseUrl(att.path);
    return (
      <a href={src} target="_blank" rel="noreferrer" className="mt-1 block w-fit max-w-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- immagine dallo spazio pubblico di Supabase */}
        <img
          src={src}
          alt={att.name}
          width={att.w}
          height={att.h}
          loading="lazy"
          className="max-h-[22.5rem] w-auto max-w-[min(100%,22.5rem)] rounded-xl border border-white/10 object-cover"
        />
      </a>
    );
  }
  if (att.kind === "video") {
    return (
      <video
        src={showcaseUrl(att.path)}
        controls
        playsInline
        preload="metadata"
        className="mt-1 max-h-[22.5rem] w-full max-w-[22.5rem] rounded-xl border border-white/10 bg-black"
      />
    );
  }
  return (
    <a
      href={att.url}
      target="_blank"
      rel="noreferrer"
      className="mt-1 flex w-full max-w-[22.5rem] items-center gap-3 rounded-xl border border-white/10 bg-card p-3 hover:border-accent/40"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent/20 text-accent-soft">
        <IconFile size={22} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[0.875rem] font-semibold">{att.name}</span>
        <span className="text-[0.75rem] text-faint">{formatSize(att.size)} · Apri su Google Drive</span>
      </span>
    </a>
  );
}

/** Allegato non ancora caricato (modalità demo): si mostra dal file locale. */
export function LocalAttachmentView({ pending }: { pending: Pending }) {
  if (pending.kind === "image" && pending.url)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- anteprima locale (blob:)
      <img
        src={pending.url}
        alt={pending.file.name}
        className="mt-1 max-h-[22.5rem] w-auto max-w-[min(100%,22.5rem)] rounded-xl border border-white/10 object-cover"
      />
    );
  if (pending.kind === "video" && pending.url)
    return (
      <video
        src={pending.url}
        controls
        playsInline
        preload="metadata"
        className="mt-1 max-h-[22.5rem] w-full max-w-[22.5rem] rounded-xl border border-white/10 bg-black"
      />
    );
  return (
    <span className="mt-1 flex w-full max-w-[22.5rem] items-center gap-3 rounded-xl border border-white/10 bg-card p-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent/20 text-accent-soft">
        <IconFile size={22} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[0.875rem] font-semibold">{pending.file.name}</span>
        <span className="text-[0.75rem] text-faint">{formatSize(pending.file.size)} · Apri su Google Drive</span>
      </span>
    </span>
  );
}

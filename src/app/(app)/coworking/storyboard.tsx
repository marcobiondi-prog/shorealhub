"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { IconFilm, IconLink, IconTrash } from "@/components/icons";

/**
 * Scene di storyboard sulla lavagna: una nota con un fotogramma (immagine o frame di un video) e la
 * didascalia, numerata nell'ordine di lettura (righe dall'alto, poi da sinistra). Le scene si collegano
 * da sole con una freccia, così la lavagna diventa la sequenza dello showreel.
 *
 * Nel database una scena è una nota normale: il testo inizia con la riga «§scena» seguita, se c'è,
 * dall'indirizzo dell'immagine; sotto c'è la didascalia.
 */
export const SCENE_MARK = "§scena";
export const SCENE_W = 260;
export const SCENE_H = 270;
const BODY_MAX = 500;

export type Scene = { image: string | null; caption: string };

export const parseScene = (body: string): Scene | null => {
  if (!body.startsWith(SCENE_MARK)) return null;
  const nl = body.indexOf("\n");
  const head = nl < 0 ? body : body.slice(0, nl);
  const image = head.slice(SCENE_MARK.length).trim();
  return { image: /^https:\/\//.test(image) ? image : null, caption: nl < 0 ? "" : body.slice(nl + 1) };
};

export const sceneBody = ({ image, caption }: Scene) => {
  const head = image ? `${SCENE_MARK} ${image}` : SCENE_MARK;
  return `${head}\n${caption}`.slice(0, BODY_MAX);
};

export const captionMax = (image: string | null) =>
  BODY_MAX - (image ? SCENE_MARK.length + 1 + image.length : SCENE_MARK.length) - 1;

/** Ordine di lettura: per righe di 200 px dall'alto, poi da sinistra. */
export function sceneNumbers<T extends { id: string | number; x: number; y: number }>(scenes: T[]) {
  const sorted = [...scenes].sort((a, b) => Math.round(a.y / 200) - Math.round(b.y / 200) || a.x - b.x);
  return { sorted, number: new Map(sorted.map((s, i) => [s.id, i + 1])) };
}

/** Fotogramma pronto da caricare: JPEG largo al massimo 640 px (da una foto o dal secondo 1 di un video). */
export async function sceneFrame(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    let source: CanvasImageSource;
    let w: number;
    let h: number;
    if (file.type.startsWith("video/")) {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.src = url;
      await new Promise<void>((ok, ko) => {
        v.onloadeddata = () => ok();
        v.onerror = () => ko(new Error("Video non leggibile"));
      });
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
      await new Promise<void>((ok) => (v.onseeked = () => ok()));
      source = v;
      w = v.videoWidth;
      h = v.videoHeight;
    } else {
      const img = await createImageBitmap(file);
      source = img;
      w = img.width;
      h = img.height;
    }
    const k = Math.min(1, 640 / w);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((ok, ko) =>
      canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Immagine non convertibile"))), "image/jpeg", 0.82),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Frecce tra una scena e la successiva. */
export function SceneLinks({ scenes }: { scenes: { x: number; y: number }[] }) {
  if (scenes.length < 2) return null;
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
      <defs>
        <marker id="freccia-scena" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0L10 5L0 10z" fill="rgb(165 133 255 / 0.8)" />
        </marker>
      </defs>
      {scenes.slice(1).map((b, i) => {
        const a = scenes[i];
        const ax = a.x + SCENE_W;
        const ay = a.y + SCENE_H / 2;
        // Scena successiva su una nuova riga: la freccia scende e rientra a sinistra.
        const back = b.x < a.x + SCENE_W / 2;
        const bx = back ? b.x + SCENE_W / 2 : b.x;
        const by = back ? b.y : b.y + SCENE_H / 2;
        const d = back
          ? `M${a.x + SCENE_W / 2} ${a.y + SCENE_H} C${a.x + SCENE_W / 2} ${a.y + SCENE_H + 60} ${bx} ${by - 60} ${bx} ${by - 4}`
          : `M${ax} ${ay} C${ax + 50} ${ay} ${bx - 50} ${by} ${bx - 4} ${by}`;
        return (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="rgb(165 133 255 / 0.55)"
            strokeWidth="2.5"
            strokeDasharray="7 6"
            markerEnd="url(#freccia-scena)"
          />
        );
      })}
    </svg>
  );
}

/** Riquadro di una scena: intestazione da trascinare, fotogramma, didascalia. */
export function SceneCard({
  number,
  author,
  x,
  y,
  color,
  scene,
  canEdit,
  canDelete,
  busy,
  onHeaderDown,
  onCaption,
  onImageFile,
  onImageLink,
  onRemove,
}: {
  number: number;
  author: string;
  x: number;
  y: number;
  color: string;
  scene: Scene;
  canEdit: boolean;
  canDelete: boolean;
  busy?: boolean;
  onHeaderDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onCaption: (caption: string) => void;
  onImageFile: (file: File) => void;
  onImageLink: (url: string | null) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const takeFile = (f: File | undefined) => {
    if (f && (f.type.startsWith("image/") || f.type.startsWith("video/"))) onImageFile(f);
  };
  return (
    <div
      data-own-drop
      className={`group absolute flex flex-col overflow-hidden rounded-xl border-2 bg-[#23262d] shadow-xl ${dropping ? "ring-4 ring-accent" : ""}`}
      style={{ left: x, top: y, width: SCENE_W, borderColor: color }}
      onDragOver={(e) => {
        if (!canEdit || ![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        setDropping(false);
        if (!canEdit) return;
        e.preventDefault();
        takeFile(e.dataTransfer.files[0]);
      }}
    >
      <div
        className="flex h-8 shrink-0 cursor-grab touch-none items-center justify-between gap-2 px-2.5 text-[0.6875rem] font-semibold active:cursor-grabbing"
        style={{ background: color, color: "#1b1d22" }}
        onPointerDown={onHeaderDown}
        title="Trascina per spostare"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <IconFilm size={13} />
          <span className="shrink-0 font-extrabold">Scena {number}</span>
          <span className="truncate opacity-60">· {author}</span>
        </span>
        {canDelete && (
          <button
            type="button"
            aria-label={`Elimina scena ${number}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onRemove}
            className="p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <IconTrash size={13} />
          </button>
        )}
      </div>
      <div className="relative aspect-video w-full shrink-0 bg-black/40">
        {scene.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={scene.image} alt={`Fotogramma della scena ${number}`} className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-[0.75rem] text-faint">
            <IconFilm size={22} />
            {canEdit ? "Trascina qui un'immagine o un video" : "Nessun fotogramma"}
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-semibold">
            Carico il fotogramma…
          </span>
        )}
        {canEdit && !busy && (
          <span className="absolute right-1.5 bottom-1.5 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="rounded-md bg-black/70 px-2 py-1 text-[0.6875rem] font-semibold hover:bg-black/90"
            >
              {scene.image ? "Cambia" : "Scegli file"}
            </button>
            <button
              type="button"
              aria-label="Usa il link di un'immagine"
              title="Usa il link di un'immagine"
              onClick={() => {
                const url = prompt("Link dell'immagine (https://…)", scene.image ?? "")?.trim();
                if (url === undefined) return;
                onImageLink(url && /^https:\/\//.test(url) ? url : null);
              }}
              className="rounded-md bg-black/70 px-1.5 py-1 hover:bg-black/90"
            >
              <IconLink size={13} />
            </button>
          </span>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(e) => {
            takeFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <textarea
        aria-label={`Didascalia della scena ${number}`}
        value={scene.caption}
        readOnly={!canEdit}
        maxLength={captionMax(scene.image)}
        placeholder="Cosa si vede: inquadratura, durata, musica…"
        onChange={(e) => onCaption(e.target.value)}
        className="h-[4.75rem] resize-none bg-transparent px-3 py-2 text-[0.8125rem] leading-snug text-ink outline-none placeholder:text-faint"
      />
    </div>
  );
}

"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconUpload } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import { isPhoto } from "@/lib/photo-video";

const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm|mkv|m4v)$/i.test(f.name);
const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");

/**
 * Sul computer si possono trascinare video e foto in qualunque pagina dell'app: finiscono nel progetto, come
 * con «Importa lavori», e si apre il Generatore per seguire il caricamento. Le pagine che usano i file trascinati
 * per altro (per esempio la lavagna) lo segnano con `data-own-drop` e qui vengono lasciate stare.
 */
export function FileDrop() {
  const { mode, uploadFiles } = useReel();
  const router = useRouter();
  const pathname = usePathname();
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const depth = useRef(0);

  useEffect(() => {
    const own = (e: DragEvent) => e.target instanceof Element && !!e.target.closest("[data-own-drop]");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e) || own(e)) return;
      depth.current += 1;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    };
    const dragOver = (e: DragEvent) => {
      if (!hasFiles(e) || own(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      depth.current = 0;
      setOver(false);
      if (!hasFiles(e) || own(e)) return;
      e.preventDefault();
      const all = [...(e.dataTransfer?.files ?? [])];
      const files = all.filter((f) => isVideo(f) || isPhoto(f));
      if (!files.length) {
        setNote("Trascina video o foto: gli altri file non si possono caricare.");
        return;
      }
      if (mode !== "live") {
        setNote("Nella demo i file non si caricano: accedi per usare il tuo spazio.");
        return;
      }
      setNote(
        `${files.length} file in caricamento${all.length > files.length ? ` (${all.length - files.length} ignorati: non sono video o foto)` : ""}.`,
      );
      if (pathname !== "/generatore") router.push("/generatore");
      void uploadFiles(files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", dragOver);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", dragOver);
      window.removeEventListener("drop", drop);
    };
  }, [mode, uploadFiles, router, pathname]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <>
      {over && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-3 z-[70] flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-accent bg-canvas/85 text-center backdrop-blur-sm"
        >
          <IconUpload size={40} className="text-accent-soft" />
          <span className="text-xl font-bold">Rilascia per caricare nel progetto</span>
          <span className="text-sm text-muted">Video e foto · li trovi nel Generatore</span>
        </div>
      )}
      {note && (
        <p
          role="status"
          className="fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-line-strong bg-raised px-4 py-2.5 text-sm shadow-2xl"
        >
          {note}
        </p>
      )}
    </>
  );
}

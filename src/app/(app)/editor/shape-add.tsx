"use client";

import { IconClose } from "@/components/icons";
import { ShapeGlyph } from "@/components/shape-layers-view";
import { EMOJIS, newShapeLayer, SHAPES, shapeAspect, type ShapeKind } from "@/lib/shapes";
import { timecode } from "./use-playback";

/** Scelta di una forma o di uno sticker da aggiungere al cursore. */
export function ShapeAdd({
  t,
  onClose,
  onAdd,
}: {
  t: number;
  onClose: () => void;
  onAdd: (kind: ShapeKind, emoji?: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Aggiungi sticker o forma"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[75vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-2xl border border-line-strong bg-raised p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[0.9375rem] font-semibold">Sticker e forme</h2>
          <button
            type="button"
            aria-label="Chiudi"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10"
          >
            <IconClose size={18} />
          </button>
        </div>
        <p className="text-xs text-muted">
          Compare da {timecode(t)}. Poi la sposti sul monitor e ne cambi colore e misura.
        </p>
        <h3 className="text-xs font-semibold tracking-wide text-faint uppercase">Forme</h3>
        <div className="grid grid-cols-3 gap-2">
          {SHAPES.map((s) => {
            const preview = newShapeLayer(s.id, 0, 3);
            const w = 64;
            const h = Math.min(48, w / shapeAspect(preview));
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onAdd(s.id)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-white/5 px-1 py-2.5 hover:bg-white/10"
              >
                <span className="flex h-12 items-center justify-center">
                  <ShapeGlyph layer={{ ...preview, color: "#ffffff" }} width={h * shapeAspect(preview)} height={h} />
                </span>
                <span className="text-[0.75rem] font-medium">{s.label}</span>
              </button>
            );
          })}
        </div>
        <h3 className="text-xs font-semibold tracking-wide text-faint uppercase">Sticker</h3>
        <div className="grid grid-cols-6 gap-1.5">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={`Sticker ${e}`}
              onClick={() => onAdd("emoji", e)}
              className="flex aspect-square items-center justify-center rounded-xl bg-white/5 text-[1.625rem] hover:bg-white/10"
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import { IconMagic, IconPalette, IconText } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import {
  MIN_TEXT,
  TEXT_ANIMS,
  TEXT_COLORS,
  TEXT_PLACES,
  TEXT_STYLES,
  type TextAnimId,
  type TextLayer,
  type TextStyleId,
} from "@/lib/text-layers";
import { chip, chipRow, LayerSheet, SheetSlider, type SheetTab } from "./layer-sheet";
import { timecode } from "./use-playback";

type TextTab = "testo" | "aspetto" | "animazione";

const TABS: SheetTab<TextTab>[] = [
  { value: "testo", label: "Testo", icon: IconText },
  { value: "aspetto", label: "Aspetto", icon: IconPalette },
  { value: "animazione", label: "Animazione", icon: IconMagic },
];

/** Controlli del livello di testo selezionato. */
export function TextControls({
  layer,
  total,
  onClose,
  onDuplicate,
  onDelete,
  onPreview,
}: {
  layer: TextLayer;
  total: number;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Riproduce il testo dall'inizio, per vedere l'animazione. */
  onPreview: () => void;
}) {
  const { updateText } = useReel();
  const set = (patch: Partial<TextLayer>, key?: string) => updateText(layer.id, patch, key);
  const label = "text-xs text-muted";

  const render = (tab: TextTab) =>
    ({
      testo: (
        <>
          <textarea
            aria-label="Testo"
            value={layer.text}
            rows={2}
            maxLength={200}
            onChange={(e) => set({ text: e.target.value }, `text:${layer.id}`)}
            className="min-h-16 w-full resize-none rounded-lg border border-line-strong bg-field px-2.5 py-2 text-[0.9375rem] text-ink outline-none focus:border-accent max-md:min-h-14"
          />
          <span className={label}>Stile</span>
          <div className={chipRow} role="radiogroup" aria-label="Stile del testo">
            {TEXT_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={layer.style === s.id}
                onClick={() => set({ style: s.id as TextStyleId })}
                className={chip(layer.style === s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </>
      ),
      aspetto: (
        <>
          <span className={label}>Colore</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colore del testo">
            {TEXT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={layer.color === c}
                aria-label={`Colore ${c}`}
                onClick={() => set({ color: c })}
                className={`size-8 rounded-full border-2 max-md:size-9 ${layer.color === c ? "border-white ring-2 ring-accent" : "border-white/20"}`}
                style={{ background: c }}
              />
            ))}
          </div>
          <SheetSlider
            label="Dimensione"
            value={layer.size}
            min={0.5}
            max={2}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set({ size: v }, `size:${layer.id}`)}
          />
          <span className={label}>Posizione · o trascina il testo sul monitor</span>
          <div className={chipRow}>
            {TEXT_PLACES.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => set({ x: 0.5, y: p.y })}
                className={chip(layer.x === 0.5 && layer.y === p.y)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      ),
      animazione: (
        <>
          <div className={chipRow} role="radiogroup" aria-label="Animazione del testo">
            {TEXT_ANIMS.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={layer.anim === a.id}
                onClick={() => {
                  set({ anim: a.id as TextAnimId });
                  onPreview();
                }}
                className={chip(layer.anim === a.id)}
              >
                {a.label}
              </button>
            ))}
          </div>
          <SheetSlider
            label="Durata"
            value={layer.dur}
            min={MIN_TEXT}
            max={Math.max(MIN_TEXT, Math.min(15, total - layer.start))}
            step={0.1}
            format={(v) => `${v.toFixed(1)} s`}
            onChange={(v) => set({ dur: v }, `dur:${layer.id}`)}
          />
        </>
      ),
    })[tab];

  return (
    <LayerSheet
      label="Controlli testo"
      heading="Livello di testo"
      title={layer.text.split("\n")[0] || "Testo"}
      detail={`da ${timecode(layer.start)} · ${layer.dur.toFixed(1)} s`}
      tabs={TABS}
      render={render}
      onClose={onClose}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
    />
  );
}

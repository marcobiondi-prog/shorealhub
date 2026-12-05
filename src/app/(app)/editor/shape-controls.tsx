"use client";

import { IconMagic, IconPalette, IconShapes } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import {
  EMOJIS,
  MIN_SHAPE,
  SHAPE_ANIMS,
  SHAPE_COLORS,
  SHAPE_PLACES,
  SHAPES,
  shapeName,
  shapeSpec,
  type ShapeAnimId,
  type ShapeLayer,
} from "@/lib/shapes";
import { chip, chipRow, LayerSheet, SheetSlider, type SheetTab } from "./layer-sheet";
import { timecode } from "./use-playback";

type ShapeTab = "aspetto" | "forma" | "animazione";

const TABS: SheetTab<ShapeTab>[] = [
  { value: "aspetto", label: "Aspetto", icon: IconPalette },
  { value: "forma", label: "Forma", icon: IconShapes },
  { value: "animazione", label: "Animazione", icon: IconMagic },
];

/** Controlli dello sticker o della forma selezionata. */
export function ShapeControls({
  layer,
  total,
  onClose,
  onDuplicate,
  onDelete,
  onPreview,
}: {
  layer: ShapeLayer;
  total: number;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreview: () => void;
}) {
  const { updateShape } = useReel();
  const set = (patch: Partial<ShapeLayer>, key?: string) => updateShape(layer.id, patch, key);
  const label = "text-xs text-muted";
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const spec = shapeSpec(layer.kind);
  const emoji = layer.kind === "emoji";
  const maxDur = Math.max(MIN_SHAPE, total - layer.start);

  const render = (tab: ShapeTab) =>
    ({
      aspetto: (
        <>
          {!emoji && (
            <div className={chipRow} role="radiogroup" aria-label="Colore">
              {SHAPE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={layer.color === c}
                  aria-label={`Colore ${c}`}
                  onClick={() => set({ color: c })}
                  className={`size-8 shrink-0 rounded-full border-2 max-md:size-9 ${
                    layer.color === c ? "border-white ring-2 ring-accent" : "border-white/25"
                  }`}
                  style={{ background: c }}
                />
              ))}
              {spec?.fillable && (
                <button
                  type="button"
                  aria-pressed={layer.filled}
                  onClick={() => set({ filled: !layer.filled })}
                  className={chip(layer.filled)}
                >
                  Piena
                </button>
              )}
            </div>
          )}
          <SheetSlider
            label="Dimensione"
            value={layer.size}
            min={0.04}
            max={1}
            step={0.01}
            format={pct}
            onChange={(v) => set({ size: v }, `ssize:${layer.id}`)}
          />
          <SheetSlider
            label="Rotazione"
            value={layer.rotation}
            min={-180}
            max={180}
            step={1}
            format={(v) => `${Math.round(v)}°`}
            onChange={(v) => set({ rotation: Math.abs(v) < 3 ? 0 : v }, `srot:${layer.id}`)}
          />
          <SheetSlider
            label="Opacità"
            value={layer.opacity}
            min={0.1}
            max={1}
            step={0.05}
            format={pct}
            onChange={(v) => set({ opacity: v }, `sop:${layer.id}`)}
          />
          <span className={label}>Posizione · o trascinala sul monitor</span>
          <div className={chipRow}>
            {SHAPE_PLACES.map((p) => (
              <button key={p.label} type="button" onClick={() => set({ x: p.x, y: p.y })} className={chip(false)}>
                {p.label}
              </button>
            ))}
          </div>
        </>
      ),
      forma: (
        <>
          <div className={chipRow} role="radiogroup" aria-label="Forma">
            {SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={layer.kind === s.id}
                onClick={() => set({ kind: s.id, filled: s.filled })}
                className={chip(layer.kind === s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className={chipRow} role="radiogroup" aria-label="Sticker">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                role="radio"
                aria-checked={emoji && layer.emoji === e}
                aria-label={`Sticker ${e}`}
                onClick={() => set({ kind: "emoji", emoji: e })}
                className={`${chip(emoji && layer.emoji === e)} text-[1.125rem]`}
              >
                {e}
              </button>
            ))}
          </div>
          <SheetSlider
            label="Durata"
            value={Math.min(layer.dur, maxDur)}
            min={MIN_SHAPE}
            max={maxDur}
            step={0.1}
            format={(v) => `${v.toFixed(1)} s`}
            onChange={(v) => set({ dur: v }, `sdur:${layer.id}`)}
          />
        </>
      ),
      animazione: (
        <div className={chipRow} role="radiogroup" aria-label="Animazione della forma">
          {SHAPE_ANIMS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={layer.anim === a.id}
              onClick={() => {
                set({ anim: a.id as ShapeAnimId });
                onPreview();
              }}
              className={chip(layer.anim === a.id)}
            >
              {a.label}
            </button>
          ))}
        </div>
      ),
    })[tab];

  return (
    <LayerSheet
      label="Controlli forma"
      heading={emoji ? "Sticker" : "Forma"}
      title={shapeName(layer)}
      detail={`da ${timecode(layer.start)} · ${layer.dur.toFixed(1)} s`}
      tabs={TABS}
      render={render}
      onClose={onClose}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
    />
  );
}

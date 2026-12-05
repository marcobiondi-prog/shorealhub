"use client";

import { IconFilm, IconMagic, IconPalette } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import {
  MIN_OVERLAY,
  OVERLAY_ANIMS,
  OVERLAY_PLACES,
  OVERLAY_SHAPES,
  type OverlayAnimId,
  type OverlayLayer,
  type OverlayShape,
} from "@/lib/overlays";
import { chip, chipRow, LayerSheet, SheetSlider, type SheetTab } from "./layer-sheet";
import { timecode } from "./use-playback";

type OverlayTab = "aspetto" | "clip" | "animazione";

const TABS: SheetTab<OverlayTab>[] = [
  { value: "aspetto", label: "Aspetto", icon: IconPalette },
  { value: "clip", label: "Clip", icon: IconFilm },
  { value: "animazione", label: "Animazione", icon: IconMagic },
];

/** Controlli dell'overlay video selezionato. */
export function OverlayControls({
  layer,
  name,
  clipSeconds,
  total,
  onClose,
  onDuplicate,
  onDelete,
  onPreview,
}: {
  layer: OverlayLayer;
  name: string;
  /** Durata della clip sorgente. */
  clipSeconds: number;
  total: number;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreview: () => void;
}) {
  const { updateOverlay } = useReel();
  const set = (patch: Partial<OverlayLayer>, key?: string) => updateOverlay(layer.id, patch, key);
  const label = "text-xs text-muted";
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const maxDur = Math.max(MIN_OVERLAY, Math.min(clipSeconds - layer.from, total - layer.start));

  const render = (tab: OverlayTab) =>
    ({
      aspetto: (
        <>
          <SheetSlider
            label="Dimensione"
            value={layer.size}
            min={0.12}
            max={1}
            step={0.01}
            format={pct}
            onChange={(v) => set({ size: v }, `osize:${layer.id}`)}
          />
          <SheetSlider
            label="Opacità"
            value={layer.opacity}
            min={0.1}
            max={1}
            step={0.05}
            format={pct}
            onChange={(v) => set({ opacity: v }, `oop:${layer.id}`)}
          />
          <div className={chipRow} role="radiogroup" aria-label="Forma">
            {OVERLAY_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={layer.shape === s.id}
                onClick={() => set({ shape: s.id as OverlayShape })}
                className={chip(layer.shape === s.id)}
              >
                {s.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={layer.border}
              onClick={() => set({ border: !layer.border })}
              className={chip(layer.border)}
            >
              Bordo
            </button>
          </div>
          <span className={label}>Posizione · o trascina l&apos;overlay sul monitor</span>
          <div className={chipRow}>
            {OVERLAY_PLACES.map((p) => (
              <button key={p.label} type="button" onClick={() => set(p.at(layer))} className={chip(false)}>
                {p.label}
              </button>
            ))}
          </div>
        </>
      ),
      clip: (
        <>
          <SheetSlider
            label="Inizio nella clip"
            value={layer.from}
            min={0}
            max={Math.max(0, clipSeconds - MIN_OVERLAY)}
            step={0.1}
            format={(v) => `${v.toFixed(1)} s`}
            onChange={(v) =>
              set({ from: v, dur: Math.max(MIN_OVERLAY, Math.min(layer.dur, clipSeconds - v)) }, `ofrom:${layer.id}`)
            }
          />
          <SheetSlider
            label="Durata"
            value={Math.min(layer.dur, maxDur)}
            min={MIN_OVERLAY}
            max={maxDur}
            step={0.1}
            format={(v) => `${v.toFixed(1)} s`}
            onChange={(v) => set({ dur: v }, `odur:${layer.id}`)}
          />
          <p className="text-xs text-faint">L&apos;overlay è sempre muto: l&apos;audio resta quello del montaggio.</p>
        </>
      ),
      animazione: (
        <div className={chipRow} role="radiogroup" aria-label="Animazione dell'overlay">
          {OVERLAY_ANIMS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={layer.anim === a.id}
              onClick={() => {
                set({ anim: a.id as OverlayAnimId });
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
      label="Controlli overlay"
      heading="Overlay video"
      title={name}
      detail={`da ${timecode(layer.start)} · ${layer.dur.toFixed(1)} s`}
      tabs={TABS}
      render={render}
      onClose={onClose}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
    />
  );
}

"use client";

import { Button, Segmented } from "@/components/ui";
import { IconPlus, IconTrash } from "@/components/icons";
import type { ReelItem } from "@/lib/reel-store";
import { useReel } from "@/lib/reel-store";
import { isNeutral, MIN_SEGMENT, NEUTRAL_COLOR, SPEEDS, type ColorAdjust } from "@/lib/segments";
import { TRANSITIONS, type Transition } from "@/lib/transitions";
import { timecode } from "./use-playback";

const field =
  "min-h-9 w-full rounded-lg border border-line-strong bg-field px-2.5 text-sm text-ink tabular-nums outline-none focus:border-accent";

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-[13px] text-muted">
      <span className="flex justify-between">
        {label}
        <span className="text-ink tabular-nums">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-accent"
      />
    </label>
  );
}

/** Pannello "Controlli effetti" del segmento selezionato. */
export function EffectControls({
  item,
  isLast,
  onDuplicate,
  onDelete,
}: {
  item: ReelItem;
  isLast: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { trimSegment, updateSegment, transitions, setTransition } = useReel();
  const seg = item.seg;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const setColor = (patch: Partial<ColorAdjust>) =>
    updateSegment(seg.id, { color: { ...seg.color, ...patch } }, `color:${seg.id}`);

  return (
    <section
      aria-label="Controlli effetti"
      className="flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-line bg-card p-4 max-lg:max-h-[70vh] max-md:order-4 max-md:max-h-none"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="text-xs font-bold tracking-[0.08em] text-faint uppercase">Controlli effetti</h2>
        <span className="truncate text-[15px] font-semibold">{item.name}</span>
        <span className="text-xs text-muted tabular-nums">
          Durata nel reel {timecode(item.seconds)} · clip intera {timecode(item.clipSeconds)}
        </span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-[13px] font-semibold">Attacco e stacco</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Attacco (s)
            <input
              type="number"
              className={field}
              min={0}
              max={Math.max(0, seg.out - MIN_SEGMENT)}
              step={0.1}
              value={Number(seg.in.toFixed(2))}
              onChange={(e) => trimSegment(seg.id, "in", Number(e.target.value))}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Stacco (s)
            <input
              type="number"
              className={field}
              min={seg.in + MIN_SEGMENT}
              max={item.clipSeconds}
              step={0.1}
              value={Number(seg.out.toFixed(2))}
              onChange={(e) => trimSegment(seg.id, "out", Number(e.target.value))}
            />
          </label>
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Velocità
        <select
          className={field}
          value={seg.speed}
          onChange={(e) => updateSegment(seg.id, { speed: Number(e.target.value) })}
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {pct(s)}
              {s < 1 ? " · rallentatore" : s > 1 ? " · accelerato" : ""}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 flex w-full items-center justify-between text-[13px] font-semibold">Audio</legend>
        <Slider
          label="Volume"
          value={seg.volume}
          min={0}
          max={1}
          step={0.05}
          format={(v) => (v === 0 ? "muto" : pct(v))}
          onChange={(v) => updateSegment(seg.id, { volume: v }, `volume:${seg.id}`)}
        />
        <label className="flex items-center gap-2 text-[13px] text-muted">
          <input
            type="checkbox"
            checked={seg.volume === 0}
            onChange={(e) => updateSegment(seg.id, { volume: e.target.checked ? 0 : 1 })}
            className="size-4 accent-accent"
          />
          Disattiva l&apos;audio della clip
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-1.5 flex w-full items-center justify-between text-[13px] font-semibold">
          Colore
          {!isNeutral(seg.color) && (
            <button
              type="button"
              onClick={() => updateSegment(seg.id, { color: { ...NEUTRAL_COLOR } })}
              className="text-xs font-normal text-accent-soft underline"
            >
              Ripristina
            </button>
          )}
        </legend>
        <Slider
          label="Luminosità"
          value={seg.color.brightness}
          min={0.3}
          max={1.7}
          step={0.05}
          format={pct}
          onChange={(v) => setColor({ brightness: v })}
        />
        <Slider
          label="Contrasto"
          value={seg.color.contrast}
          min={0.3}
          max={1.7}
          step={0.05}
          format={pct}
          onChange={(v) => setColor({ contrast: v })}
        />
        <Slider
          label="Saturazione"
          value={seg.color.saturation}
          min={0}
          max={2}
          step={0.05}
          format={(v) => (v === 0 ? "bianco e nero" : pct(v))}
          onChange={(v) => setColor({ saturation: v })}
        />
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Transizione in uscita</span>
        {isLast ? (
          <p className="text-[13px] text-faint">È l&apos;ultima clip: il reel finisce qui.</p>
        ) : (
          <Segmented<Transition>
            label="Transizione in uscita"
            value={transitions[seg.id] ?? "taglio"}
            onChange={(t) => setTransition(seg.id, t)}
            options={TRANSITIONS}
          />
        )}
      </div>

      <div className="mt-auto flex gap-2">
        <Button className="flex-1" onClick={onDuplicate}>
          <IconPlus size={15} /> Duplica
        </Button>
        <Button variant="danger" className="flex-1" onClick={onDelete}>
          <IconTrash size={15} /> Elimina
        </Button>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import { IconClose, IconCopy, IconMagic, IconPalette, IconText, IconTrash } from "@/components/icons";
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
import { timecode } from "./use-playback";

export type TextTab = "testo" | "aspetto" | "animazione";

const TABS: { value: TextTab; label: string; icon: typeof IconText }[] = [
  { value: "testo", label: "Testo", icon: IconText },
  { value: "aspetto", label: "Aspetto", icon: IconPalette },
  { value: "animazione", label: "Animazione", icon: IconMagic },
];

/**
 * Controlli del livello di testo selezionato. Stessa struttura dei controlli effetti: colonna di destra
 * sul computer, barra fissa in basso con il pannello sopra sul telefono.
 */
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
  const [tab, setTab] = useState<TextTab>("testo");
  const [open, setOpen] = useState(true);
  const set = (patch: Partial<TextLayer>, key?: string) => updateText(layer.id, patch, key);

  const chip = (on: boolean) =>
    `min-h-8 rounded-lg border px-2.5 text-[12px] font-medium whitespace-nowrap max-md:min-h-9 max-md:px-3 max-md:text-[13px] ${
      on ? "border-accent bg-accent/25 text-white" : "border-line-strong text-muted hover:text-ink"
    }`;
  const chipRow =
    "flex flex-wrap gap-1.5 max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]";
  const label = "text-xs text-muted";

  const slider = (
    name: string,
    value: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onChange: (v: number) => void,
  ) => (
    <label className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[13px] text-muted max-md:grid-cols-[84px_minmax(0,1fr)_64px] max-md:items-center">
      <span className="truncate">{name}</span>
      <span className="text-right text-ink tabular-nums max-md:order-3">{format(value)}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="col-span-2 min-w-0 accent-accent max-md:order-2 max-md:col-span-1 max-md:h-8"
      />
    </label>
  );

  const content = {
    testo: (
      <>
        <textarea
          aria-label="Testo"
          value={layer.text}
          rows={2}
          maxLength={200}
          onChange={(e) => set({ text: e.target.value }, `text:${layer.id}`)}
          className="min-h-16 w-full resize-none rounded-lg border border-line-strong bg-field px-2.5 py-2 text-[15px] text-ink outline-none focus:border-accent max-md:min-h-14"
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
        {slider(
          "Dimensione",
          layer.size,
          0.5,
          2,
          0.05,
          (v) => `${Math.round(v * 100)}%`,
          (v) => set({ size: v }, `size:${layer.id}`),
        )}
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
        {slider(
          "Durata",
          layer.dur,
          MIN_TEXT,
          Math.max(MIN_TEXT, Math.min(15, total - layer.start)),
          0.1,
          (v) => `${v.toFixed(1)} s`,
          (v) => set({ dur: v }, `dur:${layer.id}`),
        )}
      </>
    ),
  }[tab];

  const pickTab = (t: TextTab) => {
    if (t === tab) setOpen((o) => !o);
    else {
      setTab(t);
      setOpen(true);
    }
  };
  const barBtn = "flex min-h-13 min-w-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[11px]";

  return (
    <section
      aria-label="Controlli testo"
      className="flex min-h-0 min-w-0 flex-col gap-3 rounded-2xl border border-line bg-card p-4 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:gap-0 max-md:rounded-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:bg-[#202227] max-md:p-0 max-md:shadow-[0_-10px_30px_rgb(0_0_0/0.5)]"
    >
      <div className="flex items-start justify-between gap-2 max-md:items-center max-md:px-4 max-md:pt-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-xs font-bold tracking-[0.08em] text-faint uppercase max-md:hidden">Livello di testo</h2>
          <span className="truncate text-[15px] font-semibold max-md:text-sm">
            {layer.text.split("\n")[0] || "Testo"}
          </span>
          <span className="text-xs text-muted tabular-nums max-md:hidden">
            da {timecode(layer.start)} · {layer.dur.toFixed(1)} s
          </span>
        </div>
        <div className="flex shrink-0 gap-1 max-md:hidden">
          <button
            type="button"
            onClick={onDuplicate}
            aria-label="Duplica il testo"
            title="Duplica"
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10 hover:text-ink"
          >
            <IconCopy size={17} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Elimina il testo"
            title="Elimina"
            className="flex size-9 items-center justify-center rounded-lg text-[#f5b2a6] hover:bg-[#f29a8a]/10"
          >
            <IconTrash size={17} />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi i controlli"
          className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted md:hidden"
        >
          <IconClose size={20} />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Controlli testo"
        className="grid grid-cols-3 gap-1 rounded-[10px] bg-white/5 p-1 max-md:hidden"
      >
        {TABS.map(({ value, label: l }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={value === tab}
            onClick={() => setTab(value)}
            className={`min-h-8 truncate rounded-lg px-1.5 text-[12.5px] font-medium ${
              value === tab ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        aria-label={TABS.find((x) => x.value === tab)?.label}
        className={`flex min-h-0 flex-col gap-3 overflow-y-auto [&>*]:shrink-0 max-md:max-h-[34vh] max-md:gap-2 max-md:px-4 max-md:pt-2 max-md:pb-2 ${open ? "" : "max-md:hidden"}`}
      >
        {content}
      </div>

      <div
        role="toolbar"
        aria-label="Strumenti del testo"
        className="flex gap-1 overflow-x-auto border-t border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [scrollbar-width:none] md:hidden"
      >
        {TABS.map(({ value, label: l, icon: Icon }) => {
          const on = value === tab && open;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => pickTab(value)}
              className={`${barBtn} ${on ? "bg-accent/25 text-white" : "text-muted"}`}
            >
              <Icon size={22} />
              {l}
            </button>
          );
        })}
        <span className="my-2 w-px shrink-0 bg-white/10" />
        <button type="button" onClick={onDuplicate} className={`${barBtn} text-muted`}>
          <IconCopy size={22} />
          Duplica
        </button>
        <button type="button" onClick={onDelete} className={`${barBtn} text-[#f5b2a6]`}>
          <IconTrash size={22} />
          Elimina
        </button>
      </div>
    </section>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { IconClose, IconCopy, IconTrash } from "@/components/icons";

export type SheetTab<T extends string> = { value: T; label: string; icon: (p: { size?: number }) => ReactNode };

/** Pulsanti a scelta singola, usati in tutti i pannelli dei livelli. */
export const chip = (on: boolean) =>
  `min-h-8 rounded-lg border px-2.5 text-[0.75rem] font-medium whitespace-nowrap max-md:min-h-9 max-md:px-3 max-md:text-[0.8125rem] ${
    on ? "border-accent bg-accent/25 text-white" : "border-line-strong text-muted hover:text-ink"
  }`;
/** Riga di pulsanti: va a capo sul computer, scorre di lato sul telefono. */
export const chipRow =
  "flex flex-wrap gap-1.5 max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]";

export function SheetSlider({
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
    <label className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[0.8125rem] text-muted max-md:grid-cols-[5.25rem_minmax(0,1fr)_4rem] max-md:items-center">
      <span className="truncate">{label}</span>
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
}

/**
 * Pannello di un livello (testo, overlay): colonna di destra sul computer, barra fissa in basso con il
 * pannello della scheda sopra sul telefono, come i controlli effetti delle clip.
 */
export function LayerSheet<T extends string>({
  label,
  heading,
  title,
  detail,
  tabs,
  render,
  onClose,
  onDuplicate,
  onDelete,
}: {
  /** Nome accessibile del pannello e della barra del telefono. */
  label: string;
  heading: string;
  title: string;
  detail: string;
  tabs: SheetTab<T>[];
  render: (tab: T) => ReactNode;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [tab, setTab] = useState<T>(tabs[0].value);
  const [open, setOpen] = useState(true);
  const pickTab = (t: T) => {
    if (t === tab) setOpen((o) => !o);
    else {
      setTab(t);
      setOpen(true);
    }
  };
  const barBtn = "flex min-h-13 min-w-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[0.6875rem]";

  return (
    <section
      aria-label={label}
      className="flex min-h-0 min-w-0 flex-col gap-3 rounded-2xl border border-line bg-card p-4 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:gap-0 max-md:rounded-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:bg-[#202227] max-md:p-0 max-md:shadow-[0_-10px_30px_rgb(0_0_0/0.5)]"
    >
      <div className="flex items-start justify-between gap-2 max-md:items-center max-md:px-4 max-md:pt-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-xs font-bold tracking-[0.08em] text-faint uppercase max-md:hidden">{heading}</h2>
          <span className="truncate text-[0.9375rem] font-semibold max-md:text-sm">{title}</span>
          <span className="text-xs text-muted tabular-nums max-md:hidden">{detail}</span>
        </div>
        <div className="flex shrink-0 gap-1 max-md:hidden">
          <button
            type="button"
            onClick={onDuplicate}
            aria-label="Duplica"
            title="Duplica"
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10 hover:text-ink"
          >
            <IconCopy size={17} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Elimina"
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
        aria-label={label}
        className="grid grid-cols-3 gap-1 rounded-[0.625rem] bg-white/5 p-1 max-md:hidden"
      >
        {tabs.map(({ value, label: l }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={value === tab}
            onClick={() => setTab(value)}
            className={`min-h-8 truncate rounded-lg px-1.5 text-[0.7812rem] font-medium ${
              value === tab ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        aria-label={tabs.find((x) => x.value === tab)?.label}
        className={`flex min-h-0 flex-col gap-3 overflow-y-auto [&>*]:shrink-0 max-md:max-h-[34vh] max-md:gap-2 max-md:px-4 max-md:pt-2 max-md:pb-2 ${open ? "" : "max-md:hidden"}`}
      >
        {render(tab)}
      </div>

      <div
        role="toolbar"
        aria-label={`Strumenti: ${label}`}
        className="flex gap-1 overflow-x-auto border-t border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [scrollbar-width:none] md:hidden"
      >
        {tabs.map(({ value, label: l, icon: Icon }) => {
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

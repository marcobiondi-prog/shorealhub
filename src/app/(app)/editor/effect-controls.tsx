"use client";

import { useEffect, useState } from "react";
import { Segmented } from "@/components/ui";
import {
  IconClose,
  IconCopy,
  IconExpand,
  IconFilters,
  IconMagic,
  IconSparkle,
  IconPalette,
  IconScissors,
  IconTransition,
  IconTrash,
  IconVolume,
} from "@/components/icons";
import type { ReelItem } from "@/lib/reel-store";
import { useReel } from "@/lib/reel-store";
import { isNeutral, MIN_SEGMENT, NEUTRAL_COLOR, SPEEDS, type ColorAdjust } from "@/lib/segments";
import { TRANSITIONS, type Transition } from "@/lib/transitions";
import { timecode } from "./use-playback";
import { thumb } from "@/lib/data";
import {
  ANIMS,
  animLabel,
  COMBOS,
  FXS,
  LOOKS,
  lookCss,
  NO_ANIM,
  PHOTO_MOTIONS,
  type Anim,
  type AnimKind,
  type ComboKind,
  type FxId,
  type LookId,
} from "@/lib/effects";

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
    // Telefono: etichetta, cursore e valore sulla stessa riga, per tenere il pannello basso.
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

export type EffectTab =
  | "movimento"
  | "taglio"
  | "audio"
  | "colore"
  | "filtri"
  | "effetti"
  | "animazioni"
  | "transizione";
export type PreviewKind = "in" | "out" | "combo" | "effetto" | "transizione";

const TABS: { value: EffectTab; label: string; icon: typeof IconScissors }[] = [
  { value: "taglio", label: "Taglio", icon: IconScissors },
  { value: "audio", label: "Audio", icon: IconVolume },
  { value: "colore", label: "Colore", icon: IconPalette },
  { value: "filtri", label: "Filtri", icon: IconFilters },
  { value: "effetti", label: "Effetti", icon: IconSparkle },
  { value: "animazioni", label: "Animazioni", icon: IconMagic },
  { value: "transizione", label: "Transizione", icon: IconTransition },
];

/**
 * Controlli effetti del segmento selezionato, divisi in schede.
 * Computer: pannello nella colonna di destra. Telefono: barra strumenti fissa in basso con il pannello
 * della scheda sopra, così monitor e timeline restano in vista mentre si regola.
 */
export function EffectControls({
  item,
  isLast,
  tab,
  onTab,
  onDuplicate,
  onDelete,
  onClose,
  onPreview,
}: {
  item: ReelItem;
  isLast: boolean;
  tab: EffectTab;
  onTab: (t: EffectTab) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
  /** Riproduce il pezzo di clip dove si vede l'animazione appena scelta. */
  onPreview: (kind: PreviewKind, dur?: number) => void;
}) {
  const { trimSegment, updateSegment, transitions, setTransition } = useReel();
  /** Telefono: pannello della scheda aperto o solo barra. */
  const [open, setOpen] = useState(true);
  const [animEdge, setAnimEdge] = useState<"in" | "out" | "combo">("in");
  const seg = item.seg;
  // Le foto hanno una scheda in più, la prima: il movimento lento.
  const tabs = item.photo ? [{ value: "movimento" as const, label: "Movimento", icon: IconExpand }, ...TABS] : TABS;
  const current: EffectTab = tab === "movimento" && !item.photo ? "colore" : tab;
  // Selezionando una foto si apre la scheda Movimento.
  useEffect(() => {
    if (item.photo) onTab("movimento");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambio di clip selezionata
  }, [seg.id]);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const setColor = (patch: Partial<ColorAdjust>) =>
    updateSegment(seg.id, { color: { ...seg.color, ...patch } }, `color:${seg.id}`);

  const anim = seg.anim ?? NO_ANIM;
  const setAnim = (patch: Partial<Anim>, edge?: "in" | "out" | "combo") => {
    const next = { ...anim, ...patch };
    const none = next.in === "nessuna" && next.out === "nessuna" && next.combo === "nessuna";
    updateSegment(seg.id, { anim: none ? undefined : next });
    if (edge && !none) onPreview(edge, next.dur);
  };
  const chip = (on: boolean) =>
    `min-h-8 rounded-lg border px-2.5 text-[0.75rem] font-medium whitespace-nowrap max-md:min-h-9 max-md:px-3 max-md:text-[0.8125rem] ${
      on ? "border-accent bg-accent/25 text-white" : "border-line-strong text-muted hover:text-ink"
    }`;

  const chipRow =
    "flex flex-wrap gap-1.5 max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]";

  const content = {
    movimento: (
      <>
        <span className="text-xs text-muted">Movimento lento sulla foto, per tutta la durata del tratto</span>
        <div
          role="radiogroup"
          aria-label="Movimento della foto"
          className="grid grid-cols-4 gap-1.5 max-md:-mx-4 max-md:flex max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]"
        >
          {PHOTO_MOTIONS.map((m) => {
            const on = anim.combo === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setAnim({ combo: m.id }, "combo")}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border-2 p-1.5 max-md:w-[5.25rem] max-md:shrink-0 ${
                  on ? "border-accent bg-accent/15" : "border-transparent bg-white/5"
                }`}
              >
                <MotionGlyph id={m.id} />
                <span
                  className={`w-full text-center text-[0.6875rem] leading-tight ${on ? "text-white" : "text-muted"}`}
                >
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>
      </>
    ),
    taglio: (
      <>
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
        <label className="flex flex-col gap-1 text-xs text-muted">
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
      </>
    ),
    audio: (
      <>
        <Slider
          label="Volume"
          value={seg.volume}
          min={0}
          max={1}
          step={0.05}
          format={(v) => (v === 0 ? "muto" : pct(v))}
          onChange={(v) => updateSegment(seg.id, { volume: v }, `volume:${seg.id}`)}
        />
        <label className="flex items-center gap-2 text-[0.8125rem] text-muted">
          <input
            type="checkbox"
            checked={seg.volume === 0}
            onChange={(e) => updateSegment(seg.id, { volume: e.target.checked ? 0 : 1 })}
            className="size-4 accent-accent"
          />
          Disattiva l&apos;audio della clip
        </label>
      </>
    ),
    colore: (
      <>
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
          format={(v) => (v === 0 ? "B/N" : pct(v))}
          onChange={(v) => setColor({ saturation: v })}
        />
      </>
    ),
    filtri: (
      <div
        role="radiogroup"
        aria-label="Filtri pronti"
        className="grid grid-cols-5 gap-x-1.5 gap-y-1 max-md:-mx-4 max-md:flex max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]"
      >
        {LOOKS.map((l) => {
          const on = (seg.look ?? "nessuno") === l.id;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => updateSegment(seg.id, { look: l.id === "nessuno" ? undefined : (l.id as LookId) })}
              className="flex min-w-0 flex-col items-center gap-1 max-md:w-[4.5rem] max-md:shrink-0"
            >
              <span
                className={`block aspect-square w-full rounded-lg border-2 bg-cover bg-center ${on ? "border-accent" : "border-transparent"}`}
                style={{ background: thumb(item), filter: lookCss(l.id) || undefined }}
              />
              <span
                className={`w-full truncate text-center text-[0.625rem] max-md:text-[0.6875rem] ${on ? "text-white" : "text-muted"}`}
              >
                {l.label}
              </span>
            </button>
          );
        })}
      </div>
    ),
    animazioni: (
      <>
        <Segmented<"in" | "out" | "combo">
          label="Tipo di animazione"
          value={animEdge}
          onChange={setAnimEdge}
          options={[
            { value: "in", label: anim.in !== "nessuna" ? "Entrata •" : "Entrata" },
            { value: "out", label: anim.out !== "nessuna" ? "Uscita •" : "Uscita" },
            { value: "combo", label: anim.combo !== "nessuna" ? "Continua •" : "Continua" },
          ]}
        />
        {animEdge !== "combo" && (
          <Slider
            label="Durata"
            value={anim.dur}
            min={0.2}
            max={2}
            step={0.1}
            format={(v) => `${v.toFixed(1).replace(".", ",")} s`}
            onChange={(v) => updateSegment(seg.id, { anim: { ...anim, dur: v } }, `anim:${seg.id}`)}
          />
        )}
        <div className="flex flex-wrap gap-1.5 max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]">
          {animEdge === "combo"
            ? COMBOS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={anim.combo === c.id}
                  onClick={() => setAnim({ combo: c.id as ComboKind }, "combo")}
                  className={chip(anim.combo === c.id)}
                >
                  {c.label}
                </button>
              ))
            : ANIMS.map((a) => {
                const on = anim[animEdge] === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setAnim({ [animEdge]: a.id as AnimKind }, animEdge)}
                    className={chip(on)}
                  >
                    {animLabel(a.id, animEdge)}
                  </button>
                );
              })}
        </div>
      </>
    ),
    effetti: (
      <>
        <span className="text-xs text-muted">Effetto per tutta la clip</span>
        <div className={chipRow}>
          {FXS.map((f) => {
            const on = (seg.fx ?? "nessuno") === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  updateSegment(seg.id, { fx: f.id === "nessuno" ? undefined : (f.id as FxId) });
                  if (f.id !== "nessuno") onPreview("effetto");
                }}
                className={chip(on)}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </>
    ),
    transizione: isLast ? (
      <p className="text-[0.8125rem] text-faint">È l&apos;ultima clip: il reel finisce qui.</p>
    ) : (
      <>
        <span className="text-xs text-muted">Transizione verso la clip successiva</span>
        <div className={chipRow}>
          {TRANSITIONS.map((tr) => {
            const on = (transitions[seg.id] ?? "taglio") === tr.value;
            return (
              <button
                key={tr.value}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setTransition(seg.id, tr.value as Transition);
                  onPreview("transizione");
                }}
                className={chip(on)}
              >
                {tr.label}
              </button>
            );
          })}
        </div>
      </>
    ),
  }[current];

  const pickTab = (t: EffectTab) => {
    if (t === current) setOpen((o) => !o);
    else {
      onTab(t);
      setOpen(true);
    }
  };
  const barBtn = "flex min-h-13 min-w-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[0.6875rem]";

  return (
    <section
      aria-label="Controlli effetti"
      className="flex min-h-0 min-w-0 flex-col gap-3 rounded-2xl border border-line bg-card p-4 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:gap-0 max-md:rounded-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:bg-[#202227] max-md:p-0 max-md:shadow-[0_-10px_30px_rgb(0_0_0/0.5)]"
    >
      <div className="flex items-start justify-between gap-2 max-md:items-center max-md:px-4 max-md:pt-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-xs font-bold tracking-[0.08em] text-faint uppercase max-md:hidden">Controlli effetti</h2>
          <span className="truncate text-[0.9375rem] font-semibold max-md:text-sm">{item.name}</span>
          <span className="text-xs text-muted tabular-nums max-md:hidden">
            {timecode(item.seconds)} nel reel · clip {timecode(item.clipSeconds)}
          </span>
        </div>
        {current === "colore" && !isNeutral(seg.color) && (
          <button
            type="button"
            onClick={() => updateSegment(seg.id, { color: { ...NEUTRAL_COLOR } })}
            className="ml-auto shrink-0 rounded-md px-2 py-1 text-xs text-accent-soft hover:bg-white/10"
          >
            Ripristina
          </button>
        )}
        <div className="flex shrink-0 gap-1 max-md:hidden">
          <button
            type="button"
            onClick={onDuplicate}
            aria-label="Duplica la clip"
            title="Duplica"
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10 hover:text-ink"
          >
            <IconCopy size={17} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Elimina la clip"
            title="Elimina con chiusura"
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

      {/* Computer: schede su due righe, così ci stanno tutte nella colonna. */}
      <div
        role="tablist"
        aria-label="Controlli"
        className="grid grid-cols-3 gap-1 rounded-[0.625rem] bg-white/5 p-1 max-md:hidden"
      >
        {tabs.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={value === current}
            onClick={() => onTab(value)}
            className={`min-h-8 truncate rounded-lg px-1.5 text-[0.7812rem] font-medium ${
              value === current ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        aria-label={tabs.find((t) => t.value === current)?.label}
        className={`flex min-h-0 flex-col gap-3 overflow-y-auto [&>*]:shrink-0 max-md:max-h-[34vh] max-md:gap-2 max-md:px-4 max-md:pt-2 max-md:pb-2 ${open ? "" : "max-md:hidden"}`}
      >
        {content}
      </div>

      {/* Telefono: barra strumenti */}
      <div
        role="toolbar"
        aria-label="Strumenti della clip"
        className="flex gap-1 overflow-x-auto border-t border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [scrollbar-width:none] md:hidden"
      >
        {tabs.map(({ value, label, icon: Icon }) => {
          const on = value === current && open;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => pickTab(value)}
              className={`${barBtn} ${on ? "bg-accent/25 text-white" : "text-muted"}`}
            >
              <Icon size={22} />
              {label}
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

/** Icona del movimento: un riquadro con la freccia del verso. */
function MotionGlyph({ id }: { id: string }) {
  const arrow: Record<string, string> = {
    "zoom-avanti": "M12 8v8 M8 12h8",
    "zoom-indietro": "M8 12h8",
    "scorri-sinistra": "M16 12H8 M11 9l-3 3 3 3",
    "scorri-destra": "M8 12h8 M13 9l3 3-3 3",
    "scorri-su": "M12 16V8 M9 11l3-3 3 3",
    "scorri-giu": "M12 8v8 M9 13l3 3 3-3",
    kenburns: "M8 15l8-6 M12 9h4v4",
  };
  return (
    <svg width="40" height="30" viewBox="0 0 24 24" aria-hidden className="text-ink-soft">
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.6"
      />
      {id !== "nessuna" && (
        <path
          d={arrow[id] ?? ""}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {id === "nessuna" && <circle cx="12" cy="12" r="1.8" fill="currentColor" />}
    </svg>
  );
}

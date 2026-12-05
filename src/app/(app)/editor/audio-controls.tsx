"use client";

import { IconBars, IconScissors, IconVolume } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import { MIN_AUDIO, TRACKS, type AudioLayer, type AudioTrack } from "@/lib/audio-layers";
import { chip, chipRow, LayerSheet, SheetSlider, type SheetTab } from "./layer-sheet";
import { timecode } from "./use-playback";

type AudioTab = "volume" | "taglio" | "mix";

const TABS: SheetTab<AudioTab>[] = [
  { value: "volume", label: "Volume", icon: IconVolume },
  { value: "taglio", label: "Taglio", icon: IconScissors },
  { value: "mix", label: "Mix", icon: IconBars },
];

/** Controlli della traccia audio selezionata (voce fuori campo o effetto sonoro). */
export function AudioControls({
  layer,
  total,
  onClose,
  onDuplicate,
  onDelete,
  onPreview,
}: {
  layer: AudioLayer;
  total: number;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreview: () => void;
}) {
  const { updateAudio } = useReel();
  const set = (patch: Partial<AudioLayer>, key?: string) => updateAudio(layer.id, patch, key);
  const sec = (v: number) => `${v.toFixed(1)} s`;
  const maxDur = Math.max(MIN_AUDIO, Math.min(layer.length - layer.from, total - layer.start));

  const render = (tab: AudioTab) =>
    ({
      volume: (
        <>
          <SheetSlider
            label="Volume"
            value={layer.volume}
            min={0}
            max={1.5}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set({ volume: v }, `avol:${layer.id}`)}
          />
          <SheetSlider
            label="Entrata"
            value={layer.fadeIn}
            min={0}
            max={Math.min(5, layer.dur / 2)}
            step={0.1}
            format={sec}
            onChange={(v) => set({ fadeIn: v }, `afin:${layer.id}`)}
          />
          <SheetSlider
            label="Uscita"
            value={layer.fadeOut}
            min={0}
            max={Math.min(5, layer.dur / 2)}
            step={0.1}
            format={sec}
            onChange={(v) => set({ fadeOut: v }, `afout:${layer.id}`)}
          />
        </>
      ),
      taglio: (
        <>
          <SheetSlider
            label="Inizio nel file"
            value={layer.from}
            min={0}
            max={Math.max(0, layer.length - MIN_AUDIO)}
            step={0.1}
            format={sec}
            onChange={(v) =>
              set({ from: v, dur: Math.max(MIN_AUDIO, Math.min(layer.dur, layer.length - v)) }, `afrom:${layer.id}`)
            }
          />
          <SheetSlider
            label="Durata"
            value={Math.min(layer.dur, maxDur)}
            min={MIN_AUDIO}
            max={maxDur}
            step={0.1}
            format={sec}
            onChange={(v) => set({ dur: v }, `adur:${layer.id}`)}
          />
          <button type="button" onClick={onPreview} className={`${chip(false)} self-start`}>
            ▶ Ascolta dall&apos;inizio
          </button>
        </>
      ),
      mix: (
        <>
          <button
            type="button"
            aria-pressed={layer.duck}
            onClick={() => set({ duck: !layer.duck })}
            className={`${chip(layer.duck)} self-start`}
          >
            Abbassa clip e musica mentre suona
          </button>
          <p className="text-xs text-faint">
            Il resto dell&apos;audio scende al 30% con una rampa morbida, poi torna su: la voce si capisce sempre.
          </p>
          <span className="text-xs text-muted">Traccia</span>
          <div className={chipRow} role="radiogroup" aria-label="Traccia">
            {TRACKS.map((tr) => (
              <button
                key={tr.id}
                type="button"
                role="radio"
                aria-checked={layer.track === tr.id}
                onClick={() => set({ track: tr.id as AudioTrack })}
                className={chip(layer.track === tr.id)}
              >
                {tr.label}
              </button>
            ))}
          </div>
        </>
      ),
    })[tab];

  return (
    <LayerSheet
      label="Controlli audio"
      heading={layer.track === "voce" ? "Voce fuori campo" : "Effetto sonoro"}
      title={layer.name}
      detail={`da ${timecode(layer.start)} · ${layer.dur.toFixed(1)} s`}
      tabs={TABS}
      render={render}
      onClose={onClose}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
    />
  );
}

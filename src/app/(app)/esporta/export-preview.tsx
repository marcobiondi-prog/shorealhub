"use client";

import { useEffect, useState } from "react";
import { IconPause, IconPlay, IconVolume } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import { FORMATS, formatInfo } from "@/lib/reel-format";
import type { AspectId } from "@/lib/export";
import { signedUrls } from "@/lib/supabase/clips";
import { Monitor } from "../editor/monitor";
import { indexAt, timecode, usePlayback, useReelTimes } from "../editor/use-playback";

/**
 * Anteprima del reel nel formato scelto, sempre in vista: il video riempie il fotogramma come nel file
 * esportato, con titoli, testi, forme e overlay. Sotto, la scelta del formato.
 */
export function ExportPreview({ format, onFormat }: { format: AspectId; onFormat: (f: AspectId) => void }) {
  const { reel, transitions, titles, music, mode, allClips, texts, overlays, audios, shapes } = useReel();
  const times = useReelTimes(reel, transitions);
  const total = times.total;
  const play = usePlayback(total);
  const { t } = play;
  const [muted, setMuted] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const index = indexAt(times.starts, Math.min(t, total - 1e-3));
  const current = reel[index];
  const prev = index > 0 ? reel[index - 1] : undefined;
  const prevOverlap = index > 0 ? (times.overlaps[index - 1] ?? 0) : 0;
  const outgoing =
    prev && prevOverlap > 0 && t < times.starts[index] + prevOverlap
      ? {
          item: prev,
          start: times.starts[index - 1],
          url: prev.storagePath ? urls[prev.storagePath] : undefined,
          kind: transitions[prev.id] ?? "taglio",
          p: Math.max(0, (t - times.starts[index]) / prevOverlap),
        }
      : null;

  const overlayPaths = overlays.map((l) => allClips.find((c) => c.id === l.clipId)?.storagePath);
  const pathsKey =
    mode === "live"
      ? [
          ...new Set(
            [...reel.map((c) => c.storagePath), ...overlayPaths, ...audios.map((l) => l.path)].filter(
              (p): p is string => !!p,
            ),
          ),
        ]
          .sort()
          .join("|")
      : "";
  useEffect(() => {
    if (!pathsKey) return;
    let cancelled = false;
    void signedUrls(pathsKey.split("|")).then((u) => !cancelled && setUrls((x) => ({ ...x, ...u })));
    return () => {
      cancelled = true;
    };
  }, [pathsKey]);

  const fmt = formatInfo(format);

  return (
    <div className="flex flex-col gap-2.5">
      <Monitor
        label={`Anteprima ${fmt.label} ${fmt.id}`}
        ratio={fmt.ratio}
        className="max-md:rounded-xl"
        screenClassName="relative h-[clamp(300px,52vh,560px)] w-full overflow-hidden bg-[#0b0c0f] max-md:h-[min(34vh,300px)]"
        item={current}
        start={times.starts[index] ?? 0}
        t={t}
        total={total}
        rate={play.rate}
        url={current?.storagePath ? urls[current.storagePath] : undefined}
        outgoing={outgoing}
        titles={titles}
        music={music}
        texts={texts}
        overlays={overlays}
        clips={allClips}
        urls={urls}
        audios={audios}
        shapes={shapes}
        mute={muted}
      >
        <div className="flex items-center gap-2 px-3 py-2 max-md:gap-1.5 max-md:px-2 max-md:py-1.5">
          <button
            type="button"
            aria-label={play.playing ? "Pausa" : "Riproduci l'anteprima"}
            onClick={play.toggle}
            disabled={total <= 0}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          >
            {play.playing ? <IconPause size={16} /> : <IconPlay size={16} />}
          </button>
          <input
            type="range"
            aria-label="Posizione nell'anteprima"
            min={0}
            max={Math.max(total, 0.01)}
            step={0.01}
            value={t}
            onChange={(e) => {
              play.setRate(0);
              play.seek(Number(e.target.value));
            }}
            className="min-w-0 flex-1 accent-accent"
          />
          <span className="shrink-0 text-[12px] text-muted tabular-nums">
            {timecode(t).slice(0, 5)} / {timecode(total).slice(0, 5)}
          </span>
          <button
            type="button"
            aria-label={muted ? "Attiva audio" : "Disattiva audio"}
            aria-pressed={muted}
            onClick={() => setMuted((m) => !m)}
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${muted ? "bg-white/25 text-faint" : "bg-white/10"}`}
          >
            <IconVolume size={16} />
          </button>
        </div>
      </Monitor>
      <div role="radiogroup" aria-label="Formato" className="grid grid-cols-4 gap-2 max-md:gap-1.5">
        {FORMATS.map((f) => {
          const on = f.id === format;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onFormat(f.id)}
              className={`flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1 py-2 max-md:min-h-[62px] ${
                on ? "border-accent bg-accent/15" : "border-transparent bg-card hover:bg-white/5"
              }`}
            >
              <span
                aria-hidden
                className={`rounded-[4px] border-2 ${on ? "border-accent-soft bg-accent/30" : "border-line-strong"}`}
                style={{ width: f.w / 2, height: f.h / 2 }}
              />
              <span className="text-[12px] leading-tight font-semibold">{f.label}</span>
              <span className="text-[10.5px] leading-none text-faint">{f.id}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

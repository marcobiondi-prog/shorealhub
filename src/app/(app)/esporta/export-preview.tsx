"use client";

import { useEffect, useRef, useState } from "react";
import { IconPause, IconPlay, IconVolume } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import { FORMATS, formatInfo } from "@/lib/reel-format";
import type { AspectId } from "@/lib/export";
import { signedUrls } from "@/lib/supabase/clips";
import { Monitor } from "../editor/monitor";
import { ResizeHandle } from "@/components/resize-handle";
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

  // Sul telefono, scorrendo verso il basso, l'anteprima si riduce per lasciare spazio alle impostazioni;
  // torna grande risalendo in cima. Il riferimento è il contenitore della pagina, che scorre (l'anteprima no).
  const anchor = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const fullHeight = useRef(0);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 767px)");
    let raf = 0;
    const check = () => {
      raf = 0;
      const el = anchor.current?.closest("[data-export-grid]");
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      // Soglie diverse per ridurre e ingrandire: niente sfarfallio vicino al punto di passaggio.
      setCompact((c) => phone.matches && (c ? top < 0 : top < -72));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    // Chrome, quando l'anteprima cambia altezza, sposta lo scorrimento per tenere ferma la pagina
    // («scroll anchoring»): così l'anteprima rimpicciolita tornerebbe subito grande, all'infinito.
    const html = document.documentElement;
    const before = [html.style.overflowAnchor, document.body.style.overflowAnchor];
    html.style.overflowAnchor = "none";
    document.body.style.overflowAnchor = "none";
    check();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    phone.addEventListener("change", check);
    return () => {
      cancelAnimationFrame(raf);
      html.style.overflowAnchor = before[0];
      document.body.style.overflowAnchor = before[1];
      document.removeEventListener("scroll", onScroll, { capture: true });
      phone.removeEventListener("change", check);
    };
  }, []);

  // Quando l'anteprima si riduce la pagina si accorcerebbe: in fondo il browser la farebbe risalire,
  // l'anteprima tornerebbe grande e così via (sfarfallio). Lo spazio perso si aggiunge sotto la pagina.
  useEffect(() => {
    const box = anchor.current;
    const grid = box?.closest<HTMLElement>("[data-export-grid]");
    if (!box || !grid) return;
    const ro = new ResizeObserver(() => {
      const h = box.offsetHeight;
      if (!compact) {
        fullHeight.current = Math.max(fullHeight.current, h);
        grid.style.paddingBottom = "";
      } else if (fullHeight.current > h) grid.style.paddingBottom = `${fullHeight.current - h}px`;
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      grid.style.paddingBottom = "";
    };
  }, [compact]);

  return (
    <div ref={anchor} className={`flex flex-col ${compact ? "gap-1.5" : "gap-2.5"}`}>
      <Monitor
        label={`Anteprima ${fmt.label} ${fmt.id}`}
        ratio={fmt.ratio}
        className="max-md:rounded-xl"
        screenClassName={`relative h-[var(--alto,clamp(18.75rem,52vh,35rem))] w-full overflow-hidden bg-[#0b0c0f] duration-200 max-md:transition-[height] ${
          compact ? "max-md:h-[min(17vh,9.375rem)]" : "max-md:h-[min(34vh,18.75rem)]"
        }`}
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
          <span className="shrink-0 text-[0.75rem] text-muted tabular-nums">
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
      {/* Come nell'Editor: trascinando la maniglia l'anteprima si alza o si abbassa (solo su schermi larghi). */}
      <ResizeHandle
        target={anchor}
        storageKey="reelhub.esporta.altezza"
        label="Altezza dell'anteprima"
        min={240}
        reserve={120}
      />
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
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1 py-2 ${
                compact ? "min-h-9 flex-row gap-1.5 py-1" : "min-h-[4.5rem] max-md:min-h-[3.875rem]"
              } ${on ? "border-accent bg-accent/15" : "border-transparent bg-card hover:bg-white/5"}`}
            >
              <span
                aria-hidden
                className={`rounded-[0.25rem] border-2 ${on ? "border-accent-soft bg-accent/30" : "border-line-strong"}`}
                style={{ width: f.w / (compact ? 3 : 2), height: f.h / (compact ? 3 : 2) }}
              />
              {!compact && <span className="text-[0.75rem] leading-tight font-semibold">{f.label}</span>}
              <span className={compact ? "text-[0.75rem] font-semibold" : "text-[0.6562rem] leading-none text-faint"}>
                {f.id}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

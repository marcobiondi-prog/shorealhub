"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { thumb } from "@/lib/data";
import type { ReelItem } from "@/lib/reel-store";
import { segmentFilter } from "@/lib/segments";
import { animFrame, frameTransform } from "@/lib/effects";
import { titleOpacity, type Titles } from "@/lib/titles";

/**
 * Monitor del programma: mostra il fotogramma del reel sotto il cursore. In riproduzione il video segue
 * l'orologio del montaggio (alla velocità del segmento); da fermo si posiziona a ogni spostamento del cursore.
 */
export function Monitor({
  item,
  start,
  t,
  total,
  rate,
  url,
  titles,
  music,
  children,
}: {
  item: ReelItem | undefined;
  /** Inizio del segmento nel reel. */
  start: number;
  t: number;
  total: number;
  rate: number;
  url: string | undefined;
  titles: Titles;
  music: { url?: string; volume: number } | null;
  /** Comandi sotto l'immagine. */
  children: ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const seg = item?.seg;
  const source = seg ? Math.min(seg.out, seg.in + (t - start) * seg.speed) : 0;
  const forward = rate > 0;

  // Video: velocità, volume e posizione.
  useEffect(() => {
    const v = video.current;
    if (!v || !seg || !url) return;
    const wanted = Math.max(0, source);
    if (forward) {
      v.playbackRate = Math.min(16, seg.speed * rate);
      v.volume = Math.min(1, seg.volume);
      v.muted = rate !== 1;
      // Si corregge solo se il video si è allontanato troppo dall'orologio.
      if (Math.abs(v.currentTime - wanted) > 0.3) v.currentTime = wanted;
      if (v.paused) void v.play().catch(() => {});
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - wanted) > 1 / 60) v.currentTime = wanted;
    }
  }, [source, forward, rate, seg, url]);

  // Musica, solo in riproduzione normale.
  useEffect(() => {
    const a = audio.current;
    if (!a || !music?.url) return;
    if (rate !== 1) {
      a.pause();
      return;
    }
    if (Math.abs(a.currentTime - t) > 0.35) a.currentTime = t;
    a.volume = music.volume * Math.max(0, Math.min(1, (total - t) / 2));
    if (a.paused) void a.play().catch(() => {});
  }, [rate, t, total, music]);

  const fades = titleOpacity(t, total);
  const filter = seg ? segmentFilter(seg) : "";
  // Animazioni della clip: si applicano al livello dell'immagine, sotto i titoli.
  const frame = animFrame(seg?.anim, Math.max(0, t - start), item?.seconds ?? 0);
  const layerFilter = frame.blur ? `blur(${frame.blur * 100}cqw)` : undefined;

  return (
    <section
      aria-label="Monitor del programma"
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl bg-black max-md:order-1"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-black [container-type:size] lg:aspect-auto lg:min-h-0 lg:flex-1">
        <div
          className="absolute inset-0"
          style={{
            transform: frameTransform(frame) || undefined,
            opacity: frame.opacity,
            filter: layerFilter,
            background: !url && item ? thumb(item) : undefined,
          }}
        >
          {url && seg && (
            <video
              key={url}
              ref={video}
              src={url}
              poster={item?.thumbUrl}
              preload="auto"
              playsInline
              className="absolute inset-0 size-full object-contain"
              style={{ filter: filter || undefined }}
              onLoadedMetadata={(e) => {
                e.currentTarget.currentTime = Math.max(0, source);
              }}
            />
          )}
          {!url && item && seg && filter && (
            <div className="absolute inset-0" style={{ background: thumb(item), filter }} />
          )}
        </div>
        {frame.flash > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: frame.flash }} />
        )}
        {music?.url && <audio ref={audio} src={music.url} preload="auto" />}
        {titles.enabled && fades.open > 0 && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 flex h-1/2 flex-col items-center justify-end gap-1.5 bg-gradient-to-t from-black/60 to-transparent pb-[10%] text-center"
            style={{ opacity: fades.open }}
          >
            <span className="max-w-[90%] truncate text-[clamp(16px,2.6vw,34px)] font-extrabold tracking-wide drop-shadow-lg">
              {titles.title.toUpperCase()}
            </span>
            <span className="max-w-[90%] truncate text-[clamp(10px,1vw,13px)] font-semibold tracking-[0.14em]">
              {titles.subtitle.toUpperCase()}
            </span>
          </div>
        )}
        {titles.enabled && fades.close > 0 && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-center"
            style={{ opacity: fades.close }}
          >
            <span className="text-[clamp(16px,2.4vw,30px)] font-extrabold">{titles.title}</span>
            <span className="text-[clamp(11px,1.2vw,15px)]">{titles.contacts}</span>
          </div>
        )}
        {item && (
          <span className="absolute top-3 left-3 max-w-[70%] truncate rounded-md bg-black/60 px-2 py-1 text-xs font-semibold">
            {item.name}
            {seg && seg.speed !== 1 && ` · ${Math.round(seg.speed * 100)}%`}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

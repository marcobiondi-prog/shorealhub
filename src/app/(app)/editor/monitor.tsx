"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { thumb } from "@/lib/data";
import type { ReelItem } from "@/lib/reel-store";
import { segmentFilter } from "@/lib/segments";
import { clipFrame, frameFilter, frameTransform, fxOverlays, merge, type Frame } from "@/lib/effects";
import { transitionFrame, type Transition } from "@/lib/transitions";
import { titleOpacity, type Titles } from "@/lib/titles";
import { FxOverlay } from "@/components/fx-overlay";
import { fitBox, TextLayersView } from "@/components/text-layers-view";
import type { TextLayer } from "@/lib/text-layers";
import type { ShapeLayer } from "@/lib/shapes";
import { ShapeLayersView } from "@/components/shape-layers-view";
import { OverlayLayersView } from "@/components/overlay-layers-view";
import type { OverlayLayer } from "@/lib/overlays";
import type { Clip } from "@/lib/data";
import { duckAt, type AudioLayer } from "@/lib/audio-layers";
import { AudioLayersPlayer } from "@/components/audio-layers-player";

/** Clip in uscita durante una transizione. */
export type Outgoing = { item: ReelItem; start: number; url: string | undefined; kind: Transition; p: number };

/**
 * Un livello del monitor: la clip con filtri, effetti e animazioni. Il video segue l'orologio del montaggio
 * (alla velocità del segmento) in riproduzione; da fermo si posiziona a ogni spostamento del cursore.
 */
function ClipLayer({
  item,
  start,
  t,
  rate,
  url,
  extra,
  width,
  muted,
  duck = 1,
  cover = false,
}: {
  item: ReelItem;
  start: number;
  t: number;
  rate: number;
  url: string | undefined;
  /** Movimento della transizione. */
  extra: Partial<Frame>;
  width: number;
  muted?: boolean;
  /** Abbassamento mentre parla la voce fuori campo. */
  duck?: number;
  /** Riempie il fotogramma tagliando i bordi, come l'esportazione. */
  cover?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const seg = item.seg;
  const source = Math.min(seg.out, seg.in + (t - start) * seg.speed);
  const forward = rate > 0;

  useEffect(() => {
    const v = video.current;
    if (!v || !url) return;
    const wanted = Math.max(0, source);
    if (forward) {
      v.playbackRate = Math.min(16, seg.speed * rate);
      v.volume = Math.min(1, seg.volume * duck);
      v.muted = muted || rate !== 1;
      // Si corregge solo se il video si è allontanato troppo dall'orologio.
      if (Math.abs(v.currentTime - wanted) > 0.3) v.currentTime = wanted;
      if (v.paused) void v.play().catch(() => {});
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - wanted) > 1 / 60) v.currentTime = wanted;
    }
  }, [source, forward, rate, seg, url, muted, duck]);

  const filter = segmentFilter(seg);
  const frame = merge(clipFrame(seg, Math.max(0, t - start), item.seconds), extra);
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        transform: frameTransform(frame) || undefined,
        opacity: frame.opacity,
        filter: frameFilter(frame, width) || undefined,
      }}
    >
      {url ? (
        <video
          key={url}
          ref={video}
          src={url}
          poster={item.thumbUrl}
          preload="auto"
          playsInline
          muted={muted}
          className={`absolute inset-0 size-full ${cover ? "object-cover" : "object-contain"}`}
          style={{ filter: filter || undefined }}
          onLoadedMetadata={(e) => {
            e.currentTarget.currentTime = Math.max(0, source);
          }}
        />
      ) : (
        <div className="absolute inset-0" style={{ background: thumb(item), filter: filter || undefined }} />
      )}
      <FxOverlay overlays={fxOverlays(seg.fx)} />
    </div>
  );
}

/**
 * Monitor del programma: mostra il fotogramma del reel sotto il cursore, con filtri, effetti, animazioni
 * e, durante le transizioni, la clip in uscita sotto quella in entrata (come nell'esportazione).
 */
export function Monitor({
  item,
  start,
  t,
  total,
  rate,
  url,
  outgoing,
  titles,
  music,
  texts,
  selTextId,
  onSelectText,
  onMoveText,
  overlays,
  clips,
  urls,
  selOverlayId,
  onSelectOverlay,
  onMoveOverlay,
  audios,
  shapes,
  selShapeId,
  onSelectShape,
  onMoveShape,
  mute = false,
  ratio,
  showName = !ratio,
  label = "Monitor del programma",
  className = "",
  screenClassName = "relative aspect-video w-full overflow-hidden bg-black lg:aspect-auto lg:min-h-0 lg:flex-1",
  children,
}: {
  item: ReelItem | undefined;
  /** Inizio del segmento nel reel. */
  start: number;
  t: number;
  total: number;
  rate: number;
  url: string | undefined;
  outgoing?: Outgoing | null;
  titles: Titles;
  music: { url?: string; volume: number } | null;
  texts: TextLayer[];
  selTextId?: string | null;
  onSelectText?: (id: string) => void;
  onMoveText?: (id: string, x: number, y: number) => void;
  overlays: OverlayLayer[];
  clips: Clip[];
  /** URL dei video per percorso nello storage. */
  urls: Record<string, string>;
  selOverlayId?: string | null;
  onSelectOverlay?: (id: string) => void;
  onMoveOverlay?: (id: string, x: number, y: number) => void;
  audios: AudioLayer[];
  shapes: ShapeLayer[];
  selShapeId?: string | null;
  onSelectShape?: (id: string) => void;
  onMoveShape?: (id: string, x: number, y: number) => void;
  /** Tutto l'audio spento (per esempio mentre si registra la voce). */
  mute?: boolean;
  /** Proporzioni del fotogramma esportato: il video lo riempie come nel file finale (anteprima di Esporta). */
  ratio?: number;
  /** Nome della clip in alto a sinistra (di serie solo senza `ratio`). */
  showName?: boolean;
  label?: string;
  className?: string;
  screenClassName?: string;
  /** Comandi sotto l'immagine. */
  children: ReactNode;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      setHeight(el.clientHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Musica, solo in riproduzione normale.
  useEffect(() => {
    const a = audio.current;
    if (!a || !music?.url) return;
    if (rate !== 1 || mute) {
      a.pause();
      return;
    }
    if (Math.abs(a.currentTime - t) > 0.35) a.currentTime = t;
    a.volume = music.volume * Math.max(0, Math.min(1, (total - t) / 2)) * duckAt(audios, t);
    if (a.paused) void a.play().catch(() => {});
  }, [rate, t, total, music, mute, audios]);

  const fades = titleOpacity(t, total);
  const tr = outgoing ? transitionFrame(outgoing.kind, outgoing.p) : null;
  const inFrame = (item && clipFrame(item.seg, Math.max(0, t - start), item.seconds)) || null;
  const flash = Math.max(tr?.flash ?? 0, inFrame?.flash ?? 0);
  const frame = ratio && width > 0 ? fitBox(width, height, ratio) : null;
  /** Area dei livelli, relativa al riquadro dell'immagine. */
  const box = frame ? { left: 0, top: 0, width: frame.width, height: frame.height } : fitBox(width, height);

  return (
    <section
      aria-label={label}
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl bg-black max-md:order-1 ${className}`}
    >
      <div ref={screen} className={screenClassName}>
        <div
          data-frame={ratio ? "" : undefined}
          className={`absolute overflow-hidden ${frame ? "" : "inset-0"}`}
          style={frame ?? undefined}
        >
          {outgoing && tr && (
            <ClipLayer
              key={outgoing.item.id}
              item={outgoing.item}
              start={outgoing.start}
              t={t}
              rate={rate}
              url={outgoing.url}
              width={width}
              muted
              cover={!!ratio}
              extra={{
                x: tr.outX,
                scale: tr.outScale,
                rotate: tr.outRotate,
                opacity: tr.outOpacity,
                blur: tr.blur,
                hue: tr.hue,
              }}
            />
          )}
          {item && (
            <ClipLayer
              key={item.id}
              item={item}
              start={start}
              t={t}
              rate={rate}
              url={url}
              width={width}
              muted={mute}
              duck={duckAt(audios, t)}
              cover={!!ratio}
              extra={
                tr
                  ? {
                      x: tr.inX,
                      scale: tr.inScale,
                      rotate: tr.inRotate,
                      opacity: tr.inOpacity,
                      blur: tr.blur,
                      hue: tr.hue,
                    }
                  : {}
              }
            />
          )}
          {flash > 0 && (
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: flash }} />
          )}
          {tr && tr.black > 0 && (
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: tr.black }} />
          )}
          {music?.url && <audio ref={audio} src={music.url} preload="auto" />}
          <AudioLayersPlayer layers={audios} urls={urls} t={t} playing={rate === 1} muted={mute} />
          {titles.enabled && fades.open > 0 && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 flex h-1/2 flex-col items-center justify-end gap-1.5 bg-gradient-to-t from-black/60 to-transparent pb-[10%] text-center"
              style={{ opacity: fades.open }}
            >
              <span className="max-w-[90%] truncate text-[clamp(1rem,2.6vw,2.125rem)] font-extrabold tracking-wide drop-shadow-lg">
                {titles.title.toUpperCase()}
              </span>
              <span className="max-w-[90%] truncate text-[clamp(0.625rem,1vw,0.8125rem)] font-semibold tracking-[0.14em]">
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
              <span className="text-[clamp(1rem,2.4vw,1.875rem)] font-extrabold">{titles.title}</span>
              <span className="text-[clamp(0.6875rem,1.2vw,0.9375rem)]">{titles.contacts}</span>
            </div>
          )}
          {width > 0 && height > 0 && overlays.length > 0 && (
            <div className="pointer-events-none absolute" style={box}>
              <OverlayLayersView
                layers={overlays}
                clips={clips}
                urls={urls}
                t={t}
                playing={rate === 1}
                width={box.width}
                height={box.height}
                selectedId={selOverlayId}
                onSelect={onSelectOverlay}
                onMove={onMoveOverlay}
              />
            </div>
          )}
          {width > 0 && height > 0 && shapes.length > 0 && (
            <div className="pointer-events-none absolute" style={box}>
              <ShapeLayersView
                layers={shapes}
                t={t}
                width={box.width}
                height={box.height}
                selectedId={selShapeId}
                onSelect={onSelectShape}
                onMove={onMoveShape}
              />
            </div>
          )}
          {width > 0 && height > 0 && (texts.length > 0 || selTextId) && (
            // Area del fotogramma esportato (16:9): i testi hanno le stesse posizioni e misure dell'esportazione.
            <div className="pointer-events-none absolute" style={box}>
              <TextLayersView
                layers={texts}
                t={t}
                width={box.width}
                height={box.height}
                selectedId={selTextId}
                onSelect={onSelectText}
                onMove={onMoveText}
              />
            </div>
          )}
        </div>
        {item && showName && (
          <span className="absolute top-3 left-3 max-w-[70%] truncate rounded-md bg-black/60 px-2 py-1 text-xs font-semibold">
            {item.name}
            {item.seg.speed !== 1 && ` · ${Math.round(item.seg.speed * 100)}%`}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

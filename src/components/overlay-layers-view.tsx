"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { thumb, type Clip } from "@/lib/data";
import {
  overlayFrame,
  overlayHeight,
  overlayRadius,
  overlaySource,
  type OverlayFrame,
  type OverlayLayer,
} from "@/lib/overlays";

/** Video di un overlay, tenuto allineato all'orologio del montaggio. Sempre muto: l'audio è del montaggio. */
function OverlayVideo({
  url,
  poster,
  source,
  playing,
}: {
  url: string;
  poster?: string;
  source: number;
  playing: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) {
      if (Math.abs(v.currentTime - source) > 0.3) v.currentTime = source;
      if (v.paused) void v.play().catch(() => {});
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - source) > 1 / 60) v.currentTime = source;
    }
  }, [source, playing]);
  return (
    <video
      ref={ref}
      src={url}
      poster={poster}
      muted
      playsInline
      preload="auto"
      className="absolute inset-0 size-full object-cover"
      onLoadedMetadata={(e) => {
        e.currentTarget.currentTime = source;
      }}
    />
  );
}

/**
 * Overlay video sopra il montaggio, con le stesse misure dell'esportazione.
 * Con `onMove` l'overlay selezionato si sposta trascinandolo.
 */
export function OverlayLayersView({
  layers,
  clips,
  urls,
  t,
  playing,
  width,
  height,
  selectedId,
  onSelect,
  onMove,
}: {
  layers: OverlayLayer[];
  clips: Clip[];
  /** URL dei video per percorso nello storage. */
  urls: Record<string, string>;
  t: number;
  playing: boolean;
  width: number;
  height: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}) {
  const drag = useRef<{ id: string; x0: number; y0: number; px: number; py: number } | null>(null);
  if (!width || !height) return null;

  const down = (e: ReactPointerEvent, l: OverlayLayer) => {
    if (!onSelect) return;
    e.stopPropagation();
    onSelect(l.id);
    if (!onMove) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: l.id, x0: l.x, y0: l.y, px: e.clientX, py: e.clientY };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || !onMove) return;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    onMove(d.id, clamp(d.x0 + (e.clientX - d.px) / width), clamp(d.y0 + (e.clientY - d.py) / height));
  };
  const up = () => (drag.current = null);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {layers.map((l) => {
        const clip = clips.find((c) => c.id === l.clipId);
        const live = overlayFrame(l, t);
        const selected = l.id === selectedId;
        if (!clip || (!live && !selected)) return null;
        const f: OverlayFrame = live ?? { opacity: 0.35, scale: 1, dx: 0 };
        const w = l.size * width;
        const h = overlayHeight(l, width / height) * height;
        const radius = overlayRadius(l, w, h);
        const url = clip.storagePath ? urls[clip.storagePath] : undefined;
        return (
          <div
            key={l.id}
            data-overlay-layer={l.id}
            onPointerDown={(e) => down(e, l)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={`absolute overflow-hidden bg-black ${onSelect ? "pointer-events-auto cursor-move touch-none select-none" : ""} ${
              selected ? "outline-2 outline-offset-4 outline-white/80 outline-dashed" : ""
            }`}
            style={{
              left: l.x * width - w / 2,
              top: l.y * height - h / 2,
              width: w,
              height: h,
              borderRadius: radius,
              opacity: f.opacity,
              transform: `translateX(${f.dx * width}px) scale(${f.scale})`,
              boxShadow: `0 ${w * 0.015}px ${w * 0.06}px rgba(0,0,0,0.45)`,
            }}
          >
            {url ? (
              <OverlayVideo url={url} poster={clip.thumbUrl} source={overlaySource(l, t)} playing={playing && !!live} />
            ) : (
              <div className="absolute inset-0" style={{ background: thumb(clip) }} />
            )}
            {l.border && (
              <div
                aria-hidden
                className="absolute inset-0"
                style={{ borderRadius: radius, boxShadow: `inset 0 0 0 ${Math.max(2, w * 0.012)}px #fff` }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

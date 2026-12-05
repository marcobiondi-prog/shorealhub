"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { thumb } from "@/lib/data";
import { formatTime, useReel, type ReelItem } from "@/lib/reel-store";
import { titleSeconds, type Titles } from "@/lib/titles";
import { TRANSITIONS, type Transition } from "@/lib/transitions";
import { MIN_TEXT, type TextLayer } from "@/lib/text-layers";
import { MIN_OVERLAY, type OverlayLayer } from "@/lib/overlays";
import { MIN_AUDIO, TRACKS, type AudioLayer } from "@/lib/audio-layers";
import { haptic } from "@/lib/haptics";
import { MIN_SHAPE, shapeName, type ShapeLayer } from "@/lib/shapes";

export type Tool = "select" | "razor";

/** Larghezza della colonna con i nomi delle tracce: più stretta sul telefono (variabile CSS --head). */
const HEAD = "var(--head)";
/** Distanza (px) entro cui il cursore e i bordi si agganciano ai punti di montaggio. */
const SNAP_PX = 8;
const TICK_STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];

type Drag =
  | { kind: "move"; id: string; x0: number; dx: number; active: boolean }
  | { kind: "trim"; id: string; edge: "in" | "out"; x0: number; from: number; speed: number; start: number }
  | {
      kind: "layer";
      which: "text" | "overlay" | "audio" | "shape";
      id: string;
      mode: "move" | "in" | "out";
      x0: number;
      start: number;
      dur: number;
      /** Overlay: punto della sorgente e durata della clip. */
      from: number;
      max: number;
    }
  | null;

export function Timeline({
  reel,
  starts,
  edits,
  total,
  t,
  onSeek,
  pps,
  tool,
  snap,
  selId,
  onSelect,
  transitions,
  titles,
  music,
  texts,
  selTextId,
  onSelectText,
  overlays,
  selOverlayId,
  onSelectOverlay,
  audios,
  selAudioId,
  onSelectAudio,
  shapes,
  selShapeId,
  onSelectShape,
}: {
  reel: ReelItem[];
  starts: number[];
  edits: number[];
  total: number;
  t: number;
  onSeek: (t: number) => void;
  /** Pixel per secondo (zoom). */
  pps: number;
  tool: Tool;
  snap: boolean;
  selId: string | null;
  onSelect: (id: string) => void;
  transitions: Record<string, Transition>;
  titles: Titles;
  music: { name: string; volume: number } | null;
  texts: TextLayer[];
  selTextId: string | null;
  onSelectText: (id: string) => void;
  overlays: OverlayLayer[];
  selOverlayId: string | null;
  onSelectOverlay: (id: string) => void;
  audios: AudioLayer[];
  selAudioId: string | null;
  onSelectAudio: (id: string) => void;
  shapes: ShapeLayer[];
  selShapeId: string | null;
  onSelectShape: (id: string) => void;
}) {
  const { trimSegment, moveSegment, splitAt, updateText, updateOverlay, updateAudio, updateShape, allClips } =
    useReel();
  const lanes = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [razorX, setRazorX] = useState<number | null>(null);
  const width = Math.max(total * pps, 1);
  const step = TICK_STEPS.find((s) => s * pps >= 64) ?? 300;
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);

  /** Secondi del reel sotto il puntatore. */
  const timeAt = (e: { clientX: number }) => {
    const r = lanes.current!.getBoundingClientRect();
    return Math.max(0, Math.min(total, (e.clientX - r.left) / pps));
  };
  /** Ultimo punto agganciato: lo scatto si sente una volta sola, quando ci si arriva. */
  const lastSnap = useRef<number | null>(null);
  const snapTo = (sec: number, points = edits) => {
    if (!snap) return sec;
    const hit = points.find((p) => Math.abs(p - sec) * pps <= SNAP_PX);
    if (hit !== undefined && hit !== lastSnap.current) haptic("snap");
    lastSnap.current = hit ?? null;
    return hit ?? sec;
  };
  /** Secondo intero sotto il cursore mentre si trascina il righello: uno scatto per ogni secondo. */
  const lastSecond = useRef(-1);
  const scrubTo = (sec: number) => {
    const s = Math.floor(sec);
    if (s !== lastSecond.current) {
      if (lastSecond.current >= 0) haptic("tick");
      lastSecond.current = s;
    }
    onSeek(sec);
  };
  /** Posizione di arrivo della clip trascinata: uno scatto a ogni nuovo posto. */
  const lastTarget = useRef(-1);
  const lastScroll = useRef(-1);

  const scrub = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastSecond.current = -1;
    scrubTo(snapTo(timeAt(e)));
  };

  const onSegmentDown = (e: ReactPointerEvent, c: ReelItem) => {
    if (e.button !== 0) return;
    if (tool === "razor") {
      const at = snapTo(timeAt(e), [t]);
      const id = splitAt(at);
      if (id) {
        haptic("success");
        onSelect(id);
      }
      return;
    }
    onSelect(c.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    lastTarget.current = -1;
    setDrag({ kind: "move", id: c.id, x0: e.clientX, dx: 0, active: false });
  };

  const onTrimDown = (e: ReactPointerEvent, c: ReelItem, i: number, edge: "in" | "out") => {
    if (e.button !== 0 || tool !== "select") return;
    e.stopPropagation();
    onSelect(c.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    lastTarget.current = -1;
    setDrag({
      kind: "trim",
      id: c.id,
      edge,
      x0: e.clientX,
      from: edge === "in" ? c.seg.in : c.seg.out,
      speed: c.seg.speed,
      start: starts[i],
    });
  };

  const onTextDown = (e: ReactPointerEvent, l: TextLayer, mode: "move" | "in" | "out") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelectText(l.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    const max = Infinity;
    setDrag({ kind: "layer", which: "text", id: l.id, mode, x0: e.clientX, start: l.start, dur: l.dur, from: 0, max });
  };
  const onShapeDown = (e: ReactPointerEvent, l: ShapeLayer, mode: "move" | "in" | "out") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelectShape(l.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "layer",
      which: "shape",
      id: l.id,
      mode,
      x0: e.clientX,
      start: l.start,
      dur: l.dur,
      from: 0,
      max: Infinity,
    });
  };
  const onOverlayDown = (e: ReactPointerEvent, l: OverlayLayer, mode: "move" | "in" | "out") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelectOverlay(l.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = allClips.find((x) => x.id === l.clipId);
    const max = c ? (c.duration ?? c.seconds) : l.from + l.dur;
    setDrag({
      kind: "layer",
      which: "overlay",
      id: l.id,
      mode,
      x0: e.clientX,
      start: l.start,
      dur: l.dur,
      from: l.from,
      max,
    });
  };

  const onAudioDown = (e: ReactPointerEvent, l: AudioLayer, mode: "move" | "in" | "out") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelectAudio(l.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "layer",
      which: "audio",
      id: l.id,
      mode,
      x0: e.clientX,
      start: l.start,
      dur: l.dur,
      from: l.from,
      max: l.length,
    });
  };

  const onMove = (e: ReactPointerEvent) => {
    if (tool === "razor") setRazorX(timeAt(e) * pps);
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (drag.kind === "layer") {
      // Testi e overlay: si spostano o si allungano liberamente, agganciandosi ai tagli e al cursore.
      const pts = [...edits, t];
      const d = dx / pps;
      const key = `${drag.which}-${drag.mode}:${drag.id}`;
      // Overlay e audio hanno un file sorgente: rifilando l'inizio si sposta anche l'attacco nel file.
      const overlay = drag.which === "overlay" || drag.which === "audio";
      const min =
        drag.which === "overlay"
          ? MIN_OVERLAY
          : drag.which === "audio"
            ? MIN_AUDIO
            : drag.which === "shape"
              ? MIN_SHAPE
              : MIN_TEXT;
      const update = (patch: { start?: number; dur?: number; from?: number }) =>
        drag.which === "overlay"
          ? updateOverlay(drag.id, patch, key)
          : drag.which === "audio"
            ? updateAudio(drag.id, patch, key)
            : drag.which === "shape"
              ? updateShape(drag.id, patch, key)
              : updateText(drag.id, patch, key);
      if (drag.mode === "move") {
        let start = Math.max(0, Math.min(total - drag.dur, drag.start + d));
        const end = snapTo(start + drag.dur, pts);
        start = snapTo(start, pts) !== start ? snapTo(start, pts) : end - drag.dur;
        update({ start: Math.max(0, start) });
      } else if (drag.mode === "in") {
        const end = drag.start + drag.dur;
        // Un overlay non può cominciare prima dell'inizio della sua clip.
        const earliest = overlay ? drag.start - drag.from : 0;
        const start = Math.max(0, earliest, Math.min(end - min, snapTo(drag.start + d, pts)));
        update({ start, dur: end - start, ...(overlay ? { from: drag.from + (start - drag.start) } : {}) });
      } else {
        const latest = Math.min(total, drag.start + (drag.max - drag.from));
        const end = Math.max(drag.start + min, Math.min(latest, snapTo(drag.start + drag.dur + d, pts)));
        update({ dur: end - drag.start });
      }
      return;
    }
    if (drag.kind === "move") {
      setDrag({ ...drag, dx, active: drag.active || Math.abs(dx) > 4 });
      const i = reel.findIndex((c) => c.id === drag.id);
      if (i >= 0) {
        const center = starts[i] + reel[i].seconds / 2 + dx / pps;
        const target = reel.filter((c, k) => k !== i && starts[k] + c.seconds / 2 < center).length;
        if (target !== lastTarget.current) {
          if (lastTarget.current >= 0) haptic("select");
          lastTarget.current = target;
        }
      }
      return;
    }
    // Rifilatura con chiusura: il segmento si accorcia o si allunga e i successivi scorrono.
    let value = drag.from + (dx / pps) * drag.speed;
    if (drag.edge === "out" && snap) {
      const seg = reel.find((c) => c.id === drag.id)?.seg;
      if (seg) {
        const endInReel = drag.start + (value - seg.in) / seg.speed;
        if (Math.abs(endInReel - t) * pps <= SNAP_PX) value = seg.in + (t - drag.start) * seg.speed;
      }
    }
    trimSegment(drag.id, drag.edge, value);
    // Uno scatto ogni quarto di secondo di rifilatura.
    const step = Math.round(value * 4);
    if (step !== lastTarget.current) {
      if (lastTarget.current >= 0) haptic("tick");
      lastTarget.current = step;
    }
  };

  const onUp = () => {
    if (drag?.kind === "move" && drag.active) {
      const i = reel.findIndex((c) => c.id === drag.id);
      const center = starts[i] + reel[i].seconds / 2 + drag.dx / pps;
      const target = reel.filter((c, k) => k !== i && starts[k] + c.seconds / 2 < center).length;
      moveSegment(drag.id, target);
    }
    setDrag(null);
  };

  const block = (c: ReelItem, i: number) => ({ left: starts[i] * pps, width: Math.max(4, c.seconds * pps - 2) });
  const playheadLeft = t * pps;

  return (
    <section
      aria-label="Timeline"
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card [--head:5.25rem] max-md:[--head:2.75rem]"
    >
      <div
        className="overflow-x-auto"
        onScroll={(e) => {
          // Scorrendo la timeline col dito: uno scatto per ogni secondo che passa.
          const s = Math.floor(e.currentTarget.scrollLeft / pps);
          if (s !== lastScroll.current) {
            if (lastScroll.current >= 0) haptic("tick");
            lastScroll.current = s;
          }
        }}
      >
        <div className="relative flex flex-col pb-2" style={{ width: `max(100%, calc(${width + 40}px + ${HEAD}))` }}>
          {/* Righello */}
          <div className="flex h-7 border-b border-line">
            <div className="sticky left-0 z-20 shrink-0 bg-card" style={{ width: HEAD }} />
            <div
              role="slider"
              tabIndex={-1}
              aria-label="Righello: trascina per spostare il cursore"
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(t)}
              className="relative flex-1 cursor-col-resize touch-none"
              onPointerDown={scrub}
              onPointerMove={(e) => e.buttons === 1 && scrubTo(snapTo(timeAt(e)))}
            >
              {ticks.map((s) => (
                <span
                  key={s}
                  className="absolute top-0 h-full border-l border-white/15 pl-1 text-[0.625rem] leading-6 text-faint tabular-nums"
                  style={{ left: s * pps }}
                >
                  {formatTime(Math.round(s))}
                </span>
              ))}
            </div>
          </div>

          <div className="relative flex flex-col gap-1.5 pt-2">
            {/* Tracce */}
            <Lane label="V2 · Overlay" short="V2" small>
              {overlays.length === 0 && (
                <span className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">
                  Nessun overlay · usa «Overlay»
                </span>
              )}
              {overlays.map((l) => {
                const on = l.id === selOverlayId;
                const c = allClips.find((x) => x.id === l.clipId);
                return (
                  <div
                    key={l.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={`Overlay: ${c?.name ?? "clip"}`}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectOverlay(l.id)}
                    onPointerDown={(e) => onOverlayDown(e, l, "move")}
                    className={`group absolute top-0 flex h-full cursor-grab touch-none items-center overflow-hidden rounded-md border-2 px-2 text-[0.6875rem] font-semibold select-none ${
                      on ? "z-10 border-white" : "border-black/30"
                    }`}
                    style={{
                      left: l.start * pps,
                      width: Math.max(6, l.dur * pps - 1),
                      background: c ? thumb(c) : "#444",
                    }}
                  >
                    <span className="truncate rounded bg-black/55 px-1">{c?.name ?? "Clip"}</span>
                    <TrimHandle side="in" onPointerDown={(e) => onOverlayDown(e, l, "in")} />
                    <TrimHandle side="out" onPointerDown={(e) => onOverlayDown(e, l, "out")} />
                  </div>
                );
              })}
            </Lane>

            <Lane label="V1 · Video" short="V1">
              {reel.map((c, i) => {
                const sel = c.id === selId;
                const moving = drag?.kind === "move" && drag.id === c.id && drag.active;
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={sel}
                    aria-label={`${c.name}, ${c.seconds.toFixed(1)} secondi${c.seg.speed !== 1 ? `, velocità ${Math.round(c.seg.speed * 100)}%` : ""}`}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(c.id)}
                    onPointerDown={(e) => onSegmentDown(e, c)}
                    className={`group absolute top-0 flex h-full touch-none items-end overflow-hidden rounded-md border-2 text-[0.6875rem] font-bold select-none ${
                      sel ? "z-10 border-white" : "border-black/30"
                    } ${tool === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"} ${
                      moving ? "z-20 opacity-80 shadow-2xl" : ""
                    }`}
                    style={{
                      ...block(c, i),
                      background: thumb(c),
                      transform: moving ? `translateX(${drag.dx}px)` : undefined,
                    }}
                  >
                    <span className="m-1 max-w-full truncate rounded bg-black/55 px-1.5 py-0.5">
                      {c.name}
                      {c.seg.speed !== 1 && ` · ${Math.round(c.seg.speed * 100)}%`}
                    </span>
                    {tool === "select" && (
                      <>
                        <TrimHandle
                          side="in"
                          title="Trascina per rifilare l'attacco"
                          onPointerDown={(e) => onTrimDown(e, c, i, "in")}
                        />
                        <TrimHandle
                          side="out"
                          title="Trascina per rifilare lo stacco"
                          onPointerDown={(e) => onTrimDown(e, c, i, "out")}
                        />
                      </>
                    )}
                    {i < reel.length - 1 && transitions[c.id] && transitions[c.id] !== "taglio" && (
                      <span className="absolute top-1 right-2.5 max-w-[calc(100%-1rem)] truncate rounded bg-black/70 px-1 text-[0.625rem] font-semibold">
                        {TRANSITIONS.find((x) => x.value === transitions[c.id])?.label ?? ""}
                      </span>
                    )}
                  </div>
                );
              })}
            </Lane>

            <Lane label="A1 · Audio" short="A1" small>
              {reel.map((c, i) => (
                <div
                  key={c.id}
                  aria-hidden
                  onPointerDown={() => onSelect(c.id)}
                  className={`absolute top-0 flex h-full items-center overflow-hidden rounded-md border px-1.5 text-[0.625rem] font-semibold ${
                    c.id === selId ? "border-white" : "border-success/40"
                  } ${c.seg.volume === 0 ? "bg-white/5 text-faint line-through" : "bg-success/25"}`}
                  style={block(c, i)}
                >
                  {c.seg.volume > 0 && (
                    <span
                      className="absolute inset-x-0 border-t border-success"
                      style={{ top: `${(1 - c.seg.volume) * 100}%` }}
                    />
                  )}
                  <span className="relative truncate">
                    {c.seg.volume === 0 ? "muto" : `${Math.round(c.seg.volume * 100)}%`}
                  </span>
                </div>
              ))}
            </Lane>

            {TRACKS.map((track) => {
              const list = audios.filter((l) => l.track === track.id);
              return (
                <Lane key={track.id} label={track.label} short={track.short} small>
                  {list.length === 0 && (
                    <span className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">
                      {track.id === "voce" ? "Nessuna voce · usa «Audio»" : "Nessun effetto sonoro"}
                    </span>
                  )}
                  {list.map((l) => {
                    const on = l.id === selAudioId;
                    return (
                      <div
                        key={l.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        aria-label={`Audio: ${l.name}`}
                        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectAudio(l.id)}
                        onPointerDown={(e) => onAudioDown(e, l, "move")}
                        className={`group absolute top-0 flex h-full cursor-grab touch-none items-center overflow-hidden rounded-md border px-2 text-[0.6875rem] font-semibold select-none ${
                          on ? "z-10 border-white" : track.id === "voce" ? "border-[#5ab0ff]/60" : "border-[#ff8f5a]/60"
                        } ${track.id === "voce" ? "bg-[repeating-linear-gradient(90deg,rgb(90_176_255/0.55)_0_2px,rgb(90_176_255/0.18)_2px_4px)]" : "bg-[repeating-linear-gradient(90deg,rgb(255_143_90/0.55)_0_2px,rgb(255_143_90/0.18)_2px_4px)]"}`}
                        style={{ left: l.start * pps, width: Math.max(6, l.dur * pps - 1) }}
                      >
                        <span className="truncate rounded bg-black/50 px-1">
                          {l.name}
                          {l.duck ? " · ↓ resto" : ""}
                        </span>
                        <TrimHandle side="in" onPointerDown={(e) => onAudioDown(e, l, "in")} />
                        <TrimHandle side="out" onPointerDown={(e) => onAudioDown(e, l, "out")} />
                      </div>
                    );
                  })}
                </Lane>
              );
            })}

            <Lane label="Testi" short="Tx" small>
              {texts.length === 0 && (
                <span className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">Nessun testo · usa «Testo»</span>
              )}
              {texts.map((l) => {
                const on = l.id === selTextId;
                return (
                  <div
                    key={l.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={`Testo: ${l.text}`}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectText(l.id)}
                    onPointerDown={(e) => onTextDown(e, l, "move")}
                    className={`group absolute top-0 flex h-full cursor-grab touch-none items-center overflow-hidden rounded-md border px-2 text-[0.6875rem] font-semibold select-none ${
                      on ? "z-10 border-white bg-[#f0b429]/55" : "border-[#f0b429]/60 bg-[#f0b429]/30"
                    }`}
                    style={{ left: l.start * pps, width: Math.max(6, l.dur * pps - 1) }}
                  >
                    <span className="truncate">{l.text.replace(/\n/g, " ") || "Testo"}</span>
                    <TrimHandle side="in" onPointerDown={(e) => onTextDown(e, l, "in")} />
                    <TrimHandle side="out" onPointerDown={(e) => onTextDown(e, l, "out")} />
                  </div>
                );
              })}
            </Lane>

            <Lane label="Forme" short="Fo" small>
              {shapes.length === 0 && (
                <span className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">
                  Nessuna forma · usa «Forme»
                </span>
              )}
              {shapes.map((l) => {
                const on = l.id === selShapeId;
                return (
                  <div
                    key={l.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={`Forma: ${shapeName(l)}`}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectShape(l.id)}
                    onPointerDown={(e) => onShapeDown(e, l, "move")}
                    className={`group absolute top-0 flex h-full cursor-grab touch-none items-center overflow-hidden rounded-md border px-2 text-[0.6875rem] font-semibold select-none ${
                      on ? "z-10 border-white bg-[#ff5c8a]/55" : "border-[#ff5c8a]/60 bg-[#ff5c8a]/30"
                    }`}
                    style={{ left: l.start * pps, width: Math.max(6, l.dur * pps - 1) }}
                  >
                    <span className="truncate">{l.kind === "emoji" ? l.emoji : shapeName(l)}</span>
                    <TrimHandle side="in" onPointerDown={(e) => onShapeDown(e, l, "in")} />
                    <TrimHandle side="out" onPointerDown={(e) => onShapeDown(e, l, "out")} />
                  </div>
                );
              })}
            </Lane>

            <Lane label="Titoli" short="T" small>
              {titles.enabled ? (
                <>
                  <a
                    href="#titoli-musica"
                    className="absolute top-0 h-full truncate rounded-md border border-[#b9a3ff]/60 bg-[#b9a3ff]/35 px-2 py-1.5 text-[0.6875rem] font-medium"
                    style={{ left: 0, width: titleSeconds(total) * pps }}
                  >
                    {titles.title || "Nome"}
                  </a>
                  <a
                    href="#titoli-musica"
                    className="absolute top-0 h-full truncate rounded-md border border-[#b9a3ff]/60 bg-[#b9a3ff]/35 px-2 py-1.5 text-[0.6875rem] font-medium"
                    style={{ left: (total - titleSeconds(total)) * pps, width: titleSeconds(total) * pps }}
                  >
                    Contatti
                  </a>
                </>
              ) : (
                <span className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">Titoli disattivati</span>
              )}
            </Lane>

            <Lane label="Musica" short="♪" small>
              {music ? (
                <a
                  href="#titoli-musica"
                  className="absolute top-0 h-full truncate rounded-md border border-success/50 bg-[repeating-linear-gradient(90deg,rgb(63_191_127/0.55)_0_2px,rgb(63_191_127/0.15)_2px_5px)] px-2 py-1.5 text-[0.6875rem] font-bold"
                  style={{ left: 0, width }}
                >
                  {music.name} · volume {Math.round(music.volume * 100)}%
                </a>
              ) : (
                <a href="#titoli-musica" className="py-1.5 text-[0.6875rem] whitespace-nowrap text-faint">
                  Nessuna musica · aggiungila qui sotto
                </a>
              )}
            </Lane>

            {/* Area dei puntatori sopra le tracce, per lama, rifilatura e spostamento */}
            <div
              ref={lanes}
              className="pointer-events-none absolute inset-y-0"
              style={{ left: HEAD, width }}
              aria-hidden
            >
              <div
                className="absolute inset-y-0 w-0.5 bg-[#ff5c5c]"
                style={{ left: playheadLeft, boxShadow: "0 0 0 1px rgb(0 0 0 / 0.35)" }}
              >
                <span className="absolute -top-[2.125rem] -left-[0.375rem] size-3.5 rotate-45 rounded-[2px] bg-[#ff5c5c]" />
              </div>
              {tool === "razor" && razorX !== null && (
                <div className="absolute inset-y-0 border-l-2 border-dashed border-white/80" style={{ left: razorX }} />
              )}
            </div>
          </div>
        </div>
      </div>
      {/* Gli eventi di trascinamento arrivano agli elementi catturati: li inoltriamo qui. */}
      <PointerBridge active={!!drag || tool === "razor"} onMove={onMove} onUp={onUp} />
    </section>
  );
}

/** Ascolta gli spostamenti del puntatore sull'intera finestra mentre si trascina. */
/**
 * Maniglia per rifilare un blocco: area di presa larga (fino a 24 px al tocco, 14 col mouse, mai oltre
 * il 30% del blocco così resta spazio per spostarlo) con una linguetta visibile al passaggio o se selezionato.
 */
function TrimHandle({
  side,
  title,
  onPointerDown,
}: {
  side: "in" | "out";
  title?: string;
  onPointerDown: (e: ReactPointerEvent<HTMLSpanElement>) => void;
}) {
  return (
    <span
      aria-hidden
      title={title}
      onPointerDown={onPointerDown}
      data-trim={side}
      className={`absolute inset-y-0 z-[1] flex w-[min(0.875rem,30%)] min-w-1.5 cursor-ew-resize touch-none items-center pointer-coarse:w-[min(1.5rem,30%)] ${
        side === "in" ? "left-0 justify-start pl-px" : "right-0 justify-end pr-px"
      }`}
    >
      <span className="h-3/5 max-h-7 w-1 rounded-full bg-white/0 shadow-[0_0_0_1px_rgb(0_0_0/0.35)] transition-colors group-hover:bg-white/80 group-aria-pressed:bg-white" />
    </span>
  );
}

function PointerBridge({
  active,
  onMove,
  onUp,
}: {
  active: boolean;
  onMove: (e: ReactPointerEvent) => void;
  onUp: () => void;
}) {
  if (!active) return null;
  return (
    <div
      className="fixed inset-0 z-50"
      style={{ pointerEvents: "none" }}
      ref={(el) => {
        if (!el) return;
        const move = (e: PointerEvent) => onMove(e as unknown as ReactPointerEvent);
        const up = () => onUp();
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        return () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        };
      }}
    />
  );
}

function Lane({
  label,
  short,
  small,
  children,
}: {
  label: string;
  /** Nome breve per il telefono. */
  short: string;
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-stretch">
      <span
        className="sticky left-0 z-20 flex shrink-0 items-center bg-card px-3 text-xs font-medium text-muted max-md:justify-center max-md:px-0"
        style={{ width: HEAD }}
      >
        <span className="max-md:hidden">{label}</span>
        <span aria-label={label} className="md:hidden">
          {short}
        </span>
      </span>
      <div className={`relative flex-1 ${small ? "h-[1.875rem]" : "h-16"}`}>{children}</div>
    </div>
  );
}

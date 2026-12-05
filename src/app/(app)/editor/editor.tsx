"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ButtonLink, PageTitle } from "@/components/ui";
import {
  IconClose,
  IconCursor,
  IconFilm,
  IconPause,
  IconPlay,
  IconPlus,
  IconScissors,
  IconShapes,
  IconText,
  IconVolume,
} from "@/components/icons";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";
import { signedUrls } from "@/lib/supabase/clips";
import { EffectControls, type EffectTab, type PreviewKind } from "./effect-controls";
import { Monitor } from "./monitor";
import { Timeline, type Tool } from "./timeline";
import { TitlesMusic } from "./titles-music";
import { TextControls } from "./text-controls";
import { haptic } from "@/lib/haptics";
import { OverlayControls } from "./overlay-controls";
import { AudioControls } from "./audio-controls";
import { AudioAdd } from "./audio-add";
import { ShapeAdd } from "./shape-add";
import { ShapeControls } from "./shape-controls";
import { FPS, indexAt, timecode, usePlayback, useReelTimes } from "./use-playback";

const SHORTCUTS: [string, string][] = [
  ["Spazio", "Riproduci / pausa"],
  ["J · K · L", "Indietro · stop · avanti (premi di nuovo per 2× e 4×)"],
  ["← →", "Un fotogramma indietro / avanti"],
  ["Maiusc + ← →", "Un secondo indietro / avanti"],
  ["↑ ↓", "Punto di montaggio precedente / successivo"],
  ["Home · Fine", "Inizio / fine del reel"],
  ["V", "Strumento Selezione"],
  ["C", "Strumento Lama"],
  ["Ctrl + K", "Dividi al cursore"],
  ["Q · W", "Rifila l'inizio / la fine della clip fino al cursore"],
  ["Canc", "Elimina con chiusura"],
  ["Ctrl + D", "Dissolvenza in uscita sulla clip selezionata"],
  ["Alt + ← →", "Sposta la clip selezionata"],
  ["Ctrl + Z · Ctrl + Maiusc + Z", "Annulla · Ripeti"],
  ["+ · − · \\", "Zoom avanti · indietro · adatta"],
  ["S", "Aggancio sì / no"],
];

const toolBtn = (on: boolean) =>
  `inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium whitespace-nowrap max-md:min-h-11 ${
    on ? "bg-accent/30 text-white" : "text-muted hover:bg-white/10 hover:text-ink"
  } disabled:opacity-40 disabled:hover:bg-transparent`;

const PANELS_KEY = "reelhub.editor.altezza";

export function Editor() {
  const r = useReel();
  const { reel, version, projectName, transitions, titles, music, mode, allClips, texts, overlays, audios, shapes } = r;
  const times = useReelTimes(reel, transitions);
  const total = times.total;
  const play = usePlayback(total);
  const { t } = play;
  /** Una sola selezione alla volta: una clip oppure un livello (testo, overlay, audio). */
  const [selId, setSelIdRaw] = useState<string | null>(null);
  const [layerSel, setLayerSel] = useState<{ kind: "text" | "overlay" | "audio" | "shape"; id: string } | null>(null);
  const [pickOverlay, setPickOverlay] = useState(false);
  const [pickShape, setPickShape] = useState(false);
  const [audioDialog, setAudioDialog] = useState(false);
  /** Istante del reel da cui parte la registrazione in corso. */
  const [recording, setRecording] = useState<number | null>(null);
  const selTextId = layerSel?.kind === "text" ? layerSel.id : null;
  const selOverlayId = layerSel?.kind === "overlay" ? layerSel.id : null;
  const selAudioId = layerSel?.kind === "audio" ? layerSel.id : null;
  const selShapeId = layerSel?.kind === "shape" ? layerSel.id : null;
  const selectLayer = (kind: "text" | "overlay" | "audio" | "shape", id: string | null) => {
    setLayerSel(id ? { kind, id } : null);
    if (id) setSelIdRaw(null);
  };
  const setSelTextId = (id: string | null) => selectLayer("text", id);
  const setSelOverlayId = (id: string | null) => selectLayer("overlay", id);
  const setSelAudioId = (id: string | null) => selectLayer("audio", id);
  const setSelShapeId = (id: string | null) => selectLayer("shape", id);
  const setSelId = (id: string | null) => {
    setSelIdRaw(id);
    if (id) setLayerSel(null);
  };
  const [tool, setTool] = useState<Tool>("select");
  const [snap, setSnap] = useState(true);
  const [zoom, setZoom] = useState<number | null>(null);
  const [help, setHelp] = useState(false);
  const [effectTab, setEffectTab] = useState<EffectTab>("colore");
  const [fitPps, setFitPps] = useState(20);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const wrap = useRef<HTMLDivElement>(null);
  const panels = useRef<HTMLDivElement>(null);

  // Altezza di monitor e pannelli scelta trascinando la maniglia sopra la timeline; ricordata in questo browser.
  const setPanelsHeight = (h: number | null) => {
    const el = panels.current;
    if (!el) return;
    if (h === null) {
      el.style.removeProperty("--alto");
      localStorage.removeItem(PANELS_KEY);
      return;
    }
    const v = Math.round(Math.max(220, Math.min(window.innerHeight - 160, h)));
    el.style.setProperty("--alto", `${v}px`);
    localStorage.setItem(PANELS_KEY, String(v));
  };
  useEffect(() => {
    const saved = Number(localStorage.getItem(PANELS_KEY));
    if (saved > 0) panels.current?.style.setProperty("--alto", `${saved}px`);
  }, []);
  const onDividerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = panels.current;
    if (!el || e.button !== 0) return;
    e.preventDefault();
    const y0 = e.clientY;
    const h0 = el.getBoundingClientRect().height;
    const move = (ev: PointerEvent) => setPanelsHeight(h0 + ev.clientY - y0);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.removeProperty("cursor");
    };
    document.body.style.cursor = "row-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const pps = zoom ?? fitPps;
  const index = indexAt(times.starts, Math.min(t, total - 1e-3));
  const current = reel[index];
  // Durante una transizione la clip precedente è ancora in vista, sotto quella che entra.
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
  const sel = reel.find((c) => c.id === selId) ?? null;
  const selIndex = sel ? reel.indexOf(sel) : -1;
  const selText = texts.find((l) => l.id === selTextId) ?? null;
  const selOverlay = overlays.find((l) => l.id === selOverlayId) ?? null;
  const selAudio = audios.find((l) => l.id === selAudioId) ?? null;
  const selShape = shapes.find((l) => l.id === selShapeId) ?? null;
  const selOverlayClip = selOverlay ? allClips.find((c) => c.id === selOverlay.clipId) : undefined;

  // Lo zoom "adatta" riempie la larghezza disponibile.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const section = el.firstElementChild;
      const v = section ? getComputedStyle(section).getPropertyValue("--head").trim() : "";
      // --head è in rem: va convertito in pixel con la dimensione del testo della pagina.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const head = (parseFloat(v) || 5.25) * (v.endsWith("px") ? 1 : rem);
      setFitPps(Math.max(4, (el.clientWidth - head - 60) / Math.max(total, 1)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [total]);

  // URL firmati dei video, per il monitor.
  const overlayPaths = overlays.map((l) => allClips.find((c) => c.id === l.clipId)?.storagePath);
  const paths =
    mode === "live"
      ? [
          ...new Set(
            [...reel.map((c) => c.storagePath), ...overlayPaths, ...audios.map((l) => l.path)].filter(
              (p): p is string => !!p,
            ),
          ),
        ]
      : [];
  const pathsKey = paths.sort().join("|");
  useEffect(() => {
    if (!pathsKey) return;
    let cancelled = false;
    void signedUrls(pathsKey.split("|")).then((u) => !cancelled && setUrls((x) => ({ ...x, ...u })));
    return () => {
      cancelled = true;
    };
  }, [pathsKey]);

  // Telefono: appena si seleziona una clip, monitor e timeline salgono sopra la barra degli strumenti.
  const hasSel = selId !== null || layerSel !== null;
  useEffect(() => {
    if (!hasSel) return;
    const phone = innerWidth < 768 || document.documentElement.classList.contains("force-portrait");
    const el = document.querySelector("[aria-label='Monitor del programma']");
    if (!phone || !el) return;
    const header = document.querySelector<HTMLElement>("[data-mobile-header]")?.offsetHeight ?? 64;
    const top = el.getBoundingClientRect().top - header - 8;
    if (Math.abs(top) > 4) window.scrollBy({ top, behavior: "smooth" });
  }, [hasSel]);

  /** Seleziona una clip e, se il cursore è altrove, lo porta al suo inizio: il monitor mostra ciò che si regola. */
  const selectClip = (id: string) => {
    setSelId(id);
    const i = reel.findIndex((c) => c.id === id);
    if (i < 0) return;
    const from = times.starts[i] ?? 0;
    const to = from + reel[i].seconds;
    if (t < from || t >= to - 1e-3) {
      play.setRate(0);
      play.seek(from);
    }
  };

  /** Seleziona un testo e porta il cursore dentro la sua durata, per vederlo nel monitor. */
  const selectText = (id: string) => {
    setSelIdRaw(null);
    setSelTextId(id);
    const l = texts.find((x) => x.id === id);
    if (l && (t < l.start || t > l.start + l.dur)) {
      play.setRate(0);
      play.seek(l.start + Math.min(l.dur / 2, 1));
    }
  };
  const addText = () => {
    const id = r.addText(t, total);
    haptic("success");
    setSelIdRaw(null);
    setSelTextId(id);
    // Il testo entra in dissolvenza: il cursore va dove è già del tutto visibile.
    play.setRate(0);
    play.seek(Math.min(total, Math.max(0, Math.min(t, total - 3)) + 0.6));
  };
  /** Seleziona un overlay e porta il cursore dentro la sua durata. */
  const selectOverlay = (id: string) => {
    setSelOverlayId(id);
    const l = overlays.find((x) => x.id === id);
    if (l && (t < l.start || t > l.start + l.dur)) {
      play.setRate(0);
      play.seek(l.start + Math.min(l.dur / 2, 1));
    }
  };
  const addOverlay = (clipId: string) => {
    setPickOverlay(false);
    const id = r.addOverlay(clipId, t, total);
    if (!id) return;
    haptic("success");
    setSelOverlayId(id);
    play.setRate(0);
    play.seek(Math.min(total, Math.max(0, Math.min(t, total - 3)) + 0.5));
  };
  const deleteOverlay = () => {
    if (!selOverlayId) return;
    haptic("warn");
    r.removeOverlay(selOverlayId);
    setLayerSel(null);
  };
  /** Seleziona una forma e porta il cursore dentro la sua durata. */
  const selectShape = (id: string) => {
    setSelShapeId(id);
    const l = shapes.find((x) => x.id === id);
    if (l && (t < l.start || t > l.start + l.dur)) {
      play.setRate(0);
      play.seek(l.start + Math.min(l.dur / 2, 1));
    }
  };
  const addShape = (kind: Parameters<typeof r.addShape>[0], emoji?: string) => {
    setPickShape(false);
    const id = r.addShape(kind, t, total, emoji);
    haptic("success");
    setSelShapeId(id);
    play.setRate(0);
    play.seek(Math.min(total, Math.max(0, Math.min(t, total - 3)) + 0.5));
  };
  const deleteShape = () => {
    if (!selShapeId) return;
    haptic("warn");
    r.removeShape(selShapeId);
    setLayerSel(null);
  };
  const selectAudio = (id: string) => {
    setSelAudioId(id);
    const l = audios.find((x) => x.id === id);
    if (l && (t < l.start || t > l.start + l.dur)) {
      play.setRate(0);
      play.seek(l.start);
    }
  };
  /** La registrazione della voce parte dal cursore: il montaggio scorre in muto. */
  const recordFrom = useRef(0);
  const deleteAudio = () => {
    if (!selAudioId) return;
    haptic("warn");
    r.removeAudio(selAudioId);
    setLayerSel(null);
  };
  const deleteText = () => {
    if (!selTextId) return;
    haptic("warn");
    r.removeText(selTextId);
    setSelTextId(null);
  };

  // Anteprima di un'animazione: si riproduce il pezzo di clip interessato e ci si ferma alla sua fine.
  const stopAt = useRef<number | null>(null);
  const previewAnim = (kind: PreviewKind, dur = 0.5) => {
    if (selIndex < 0 || !sel) return;
    const from = times.starts[selIndex] ?? 0;
    const to = from + sel.seconds;
    let start = from;
    let end = to;
    if (kind === "in") end = Math.min(to, from + dur + 0.6);
    else if (kind === "out") start = Math.max(from, to - Math.min(dur, sel.seconds) - 0.4);
    else if (kind === "effetto") end = Math.min(to, from + 2.5);
    else if (kind === "transizione") {
      // La transizione cade tra questa clip e la successiva: un po' prima e un po' dopo.
      const cut = times.starts[selIndex + 1] ?? to;
      const ov = times.overlaps[selIndex] ?? 0;
      start = Math.max(from, cut - 0.6);
      end = Math.min(total, cut + ov + 0.6);
    }
    stopAt.current = end;
    play.seek(start);
    play.setRate(1);
  };
  useEffect(() => {
    if (stopAt.current === null) return;
    if (play.rate !== 1) stopAt.current = null;
    else if (t >= stopAt.current - 1e-3) {
      stopAt.current = null;
      play.setRate(0);
    }
  }, [t, play]);

  const splitHere = () => {
    const id = r.splitAt(t);
    if (id) {
      haptic("success");
      setSelId(id);
    }
  };
  const rippleDelete = () => {
    if (selTextId) return deleteText();
    if (selOverlayId) return deleteOverlay();
    if (selAudioId) return deleteAudio();
    if (selShapeId) return deleteShape();
    if (!sel) return;
    haptic("warn");
    const next = reel[selIndex + 1] ?? reel[selIndex - 1];
    r.removeFromReel(sel.id);
    setSelId(next?.id ?? null);
  };
  const trimToPlayhead = (edge: "in" | "out") => {
    const c = current;
    if (!c) return;
    const src = c.seg.in + (t - times.starts[index]) * c.seg.speed;
    r.trimSegment(c.id, edge, src);
    setSelId(c.id);
    if (edge === "in") play.seek(times.starts[index]);
  };
  const jumpEdit = (dir: -1 | 1) => {
    const pts = times.edits;
    const target = dir > 0 ? pts.find((p) => p > t + 1e-3) : [...pts].reverse().find((p) => p < t - 1e-3);
    if (target !== undefined) play.seek(target);
  };
  const zoomBy = (f: number) => setZoom(Math.max(2, Math.min(400, pps * f)));

  // Scorciatoie da tastiera, come nei programmi di montaggio.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]")) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const handled = () => e.preventDefault();
      if (mod && k === "z") return (handled(), e.shiftKey ? r.redo() : r.undo());
      if (mod && k === "y") return (handled(), r.redo());
      if (mod && k === "k") return (handled(), splitHere());
      if (mod && k === "d")
        return (handled(), sel && selIndex < reel.length - 1 && r.setTransition(sel.id, "dissolvenza"));
      if (mod) return;
      if (e.altKey && (k === "arrowleft" || k === "arrowright")) {
        handled();
        if (sel) r.moveInReel(sel.id, k === "arrowleft" ? -1 : 1);
        return;
      }
      switch (k) {
        case " ":
          if (target.closest("button, [role=button]")) return;
          return (handled(), play.toggle());
        case "k":
          return play.setRate(0);
        case "l":
          return play.forward();
        case "j":
          return play.backward();
        case "arrowleft":
          return (handled(), play.setRate(0), play.seek(t - (e.shiftKey ? 1 : 1 / FPS)));
        case "arrowright":
          return (handled(), play.setRate(0), play.seek(t + (e.shiftKey ? 1 : 1 / FPS)));
        case "arrowup":
          return (handled(), jumpEdit(-1));
        case "arrowdown":
          return (handled(), jumpEdit(1));
        case "home":
          return (handled(), play.seek(0));
        case "end":
          return (handled(), play.seek(total));
        case "v":
          return setTool("select");
        case "c":
          return setTool("razor");
        case "q":
          return trimToPlayhead("in");
        case "w":
          return trimToPlayhead("out");
        case "delete":
        case "backspace":
          return (handled(), rippleDelete());
        case "+":
        case "=":
          return zoomBy(1.4);
        case "-":
          return zoomBy(1 / 1.4);
        case "\\":
          return setZoom(null);
        case "s":
          return setSnap((x) => !x);
        case "escape":
          return setHelp(false);
      }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);

  const insertAt = () => {
    // Inserisce dopo la clip sotto il cursore (o all'inizio se il reel è vuoto).
    return reel.length === 0 ? 0 : index + 1;
  };

  return (
    <main
      data-haptics
      className={`flex flex-1 flex-col gap-3 px-5 py-5 max-md:px-3 ${sel || selText || selOverlay || selAudio || selShape ? "max-md:pb-[calc(19rem+env(safe-area-inset-bottom))]" : ""}`}
    >
      <PageTitle eyebrow={`${projectName} · v${version} · salvato`} title="Editor">
        <ButtonLink href="/player">Anteprima</ButtonLink>
        <ButtonLink href="/esporta" variant="primary">
          Esporta
        </ButtonLink>
      </PageTitle>

      {reel.length === 0 && (
        <p className="text-muted">
          Il reel è vuoto: genera un reel nel Generatore oppure aggiungi le clip dal pannello Progetto qui sotto.
        </p>
      )}

      {/* Sul telefono il gruppo si scioglie: monitor, strumenti, timeline, poi i controlli effetti. */}
      <div
        ref={panels}
        className="grid grid-cols-[13.75rem_minmax(0,1fr)_18.75rem] gap-3 max-xl:grid-cols-[minmax(0,1fr)_18.75rem] max-lg:grid-cols-1 max-md:contents lg:h-[var(--alto,clamp(20rem,calc(100vh-26.875rem),35rem))]"
      >
        {/* Progetto: tutte le clip caricate */}
        <section
          aria-label="Progetto"
          className="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto rounded-2xl border border-line bg-card p-3 max-xl:hidden"
        >
          <h2 className="px-1 text-xs font-bold tracking-[0.08em] text-faint uppercase">
            Progetto · {allClips.length} clip
          </h2>
          {allClips.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-lg p-1 hover:bg-white/5">
              <div className="h-9 w-14 shrink-0 rounded bg-cover bg-center" style={{ background: thumb(c) }} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[0.8125rem] font-medium">{c.name}</span>
                <span className="text-[0.6875rem] text-faint tabular-nums">{formatTime(c.seconds)}</span>
              </div>
              <button
                type="button"
                aria-label={`Inserisci ${c.name} dopo la clip sotto il cursore`}
                title="Inserisci nella timeline dopo la clip sotto il cursore"
                onClick={() => {
                  const id = r.insertClip(c.id, insertAt());
                  if (id) setSelId(id);
                }}
                className="flex size-8 shrink-0 items-center justify-center rounded-md text-faint hover:bg-white/10 hover:text-ink"
              >
                <IconPlus size={15} />
              </button>
            </div>
          ))}
        </section>

        <Monitor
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
          selTextId={selTextId}
          onSelectText={selectText}
          onMoveText={(id, x, y) => r.updateText(id, { x, y }, `move:${id}`)}
          overlays={overlays}
          clips={allClips}
          urls={urls}
          selOverlayId={selOverlayId}
          onSelectOverlay={selectOverlay}
          onMoveOverlay={(id, x, y) => r.updateOverlay(id, { x, y }, `omove:${id}`)}
          shapes={shapes}
          selShapeId={selShapeId}
          onSelectShape={selectShape}
          onMoveShape={(id, x, y) => r.updateShape(id, { x, y }, `smove:${id}`)}
          audios={audios}
          mute={recording !== null}
        >
          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
            <span className="min-w-[9.375rem] text-sm font-semibold text-[#ff8a8a] tabular-nums max-md:min-w-0">
              {timecode(t)} <span className="font-normal text-faint">/ {timecode(total)}</span>
            </span>
            <div className="flex flex-1 items-center justify-center gap-1 max-md:order-last max-md:basis-full max-md:justify-between max-md:border-t max-md:border-white/10 max-md:pt-2">
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => jumpEdit(-1)}
                aria-label="Punto di montaggio precedente"
                title="Punto di montaggio precedente (↑)"
              >
                ⇤
              </button>
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => play.seek(t - 1 / FPS)}
                aria-label="Fotogramma precedente"
                title="Fotogramma precedente (←)"
              >
                ◂
              </button>
              <button
                type="button"
                onClick={play.toggle}
                aria-label={play.playing ? "Pausa" : "Riproduci"}
                title="Riproduci / pausa (Spazio)"
                className="flex size-10 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 max-md:size-12"
              >
                {play.playing ? <IconPause size={16} /> : <IconPlay size={16} />}
              </button>
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => play.seek(t + 1 / FPS)}
                aria-label="Fotogramma successivo"
                title="Fotogramma successivo (→)"
              >
                ▸
              </button>
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => jumpEdit(1)}
                aria-label="Punto di montaggio successivo"
                title="Punto di montaggio successivo (↓)"
              >
                ⇥
              </button>
              {play.rate !== 0 && play.rate !== 1 && (
                <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-xs tabular-nums">
                  {play.rate > 0 ? "▶" : "◀"} {Math.abs(play.rate)}×
                </span>
              )}
            </div>
            <div className="flex gap-1 max-md:ml-auto">
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => trimToPlayhead("in")}
                disabled={!current}
                title="Rifila l'inizio della clip fino al cursore (Q)"
              >
                [ Inizio qui
              </button>
              <button
                type="button"
                className={toolBtn(false)}
                onClick={() => trimToPlayhead("out")}
                disabled={!current}
                title="Rifila la fine della clip dal cursore (W)"
              >
                Fine qui ]
              </button>
            </div>
          </div>
        </Monitor>

        {selShape ? (
          <ShapeControls
            key={selShape.id}
            layer={selShape}
            total={total}
            onClose={() => setSelShapeId(null)}
            onDuplicate={() => {
              const id = r.duplicateShape(selShape.id);
              if (id) setSelShapeId(id);
            }}
            onDelete={deleteShape}
            onPreview={() => {
              stopAt.current = Math.min(total, selShape.start + Math.min(selShape.dur, 2.5));
              play.seek(selShape.start);
              play.setRate(1);
            }}
          />
        ) : selAudio ? (
          <AudioControls
            key={selAudio.id}
            layer={selAudio}
            total={total}
            onClose={() => setLayerSel(null)}
            onDuplicate={() => {
              const id = r.duplicateAudio(selAudio.id);
              if (id) setSelAudioId(id);
            }}
            onDelete={deleteAudio}
            onPreview={() => {
              stopAt.current = Math.min(total, selAudio.start + selAudio.dur);
              play.seek(selAudio.start);
              play.setRate(1);
            }}
          />
        ) : selOverlay ? (
          <OverlayControls
            key={selOverlay.id}
            layer={selOverlay}
            name={selOverlayClip?.name ?? "Clip"}
            clipSeconds={
              selOverlayClip ? (selOverlayClip.duration ?? selOverlayClip.seconds) : selOverlay.from + selOverlay.dur
            }
            total={total}
            onClose={() => setLayerSel(null)}
            onDuplicate={() => {
              const id = r.duplicateOverlay(selOverlay.id);
              if (id) setSelOverlayId(id);
            }}
            onDelete={deleteOverlay}
            onPreview={() => {
              stopAt.current = Math.min(total, selOverlay.start + Math.min(selOverlay.dur, 2.5));
              play.seek(selOverlay.start);
              play.setRate(1);
            }}
          />
        ) : selText ? (
          <TextControls
            key={selText.id}
            layer={selText}
            total={total}
            onClose={() => setSelTextId(null)}
            onDuplicate={() => {
              const id = r.duplicateText(selText.id);
              if (id) setSelTextId(id);
            }}
            onDelete={deleteText}
            onPreview={() => {
              stopAt.current = Math.min(total, selText.start + Math.min(selText.dur, 2.5));
              play.seek(selText.start);
              play.setRate(1);
            }}
          />
        ) : sel ? (
          <EffectControls
            item={sel}
            isLast={selIndex === reel.length - 1}
            tab={effectTab}
            onTab={setEffectTab}
            onClose={() => setSelId(null)}
            onPreview={previewAnim}
            onDuplicate={() => {
              const id = r.duplicateSegment(sel.id);
              if (id) setSelId(id);
            }}
            onDelete={rippleDelete}
          />
        ) : (
          <section className="flex min-h-0 flex-col gap-2 rounded-2xl border border-line bg-card p-4 text-sm text-muted max-md:order-4 max-md:p-3 max-md:text-[0.8125rem]">
            <h2 className="text-xs font-bold tracking-[0.08em] text-faint uppercase">Controlli effetti</h2>
            <p>
              Seleziona una clip nella timeline per regolare attacco, stacco, velocità, volume, colore e transizione.
            </p>
            <p>Con «Testo» aggiungi una scritta al cursore: la sposti trascinandola sul monitor.</p>
          </section>
        )}
      </div>

      {/* Come in Premiere: trascinando la maniglia la timeline si abbassa o si alza (solo su schermi larghi). */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Altezza di monitor e timeline: trascina o usa le frecce, doppio clic per tornare all'altezza iniziale"
        tabIndex={0}
        title="Trascina per abbassare o alzare la timeline · doppio clic: altezza iniziale"
        onPointerDown={onDividerDown}
        onDoubleClick={() => setPanelsHeight(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          const h = panels.current?.getBoundingClientRect().height ?? 0;
          setPanelsHeight(h + (e.key === "ArrowDown" ? 24 : -24));
        }}
        className="group -my-2 flex h-4 cursor-row-resize touch-none items-center justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-accent max-lg:hidden"
      >
        <span className="h-1 w-12 rounded-full bg-white/15 transition-colors group-hover:bg-white/50 group-active:bg-accent" />
      </div>

      {/* Barra degli strumenti */}
      <div
        role="toolbar"
        aria-label="Strumenti di montaggio"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-card px-2 py-1.5 max-md:order-2 max-md:flex-nowrap max-md:overflow-x-auto max-md:[scrollbar-width:none]"
      >
        <button
          type="button"
          aria-pressed={tool === "select"}
          className={toolBtn(tool === "select")}
          onClick={() => setTool("select")}
          title="Selezione (V): seleziona, sposta e rifila trascinando i bordi"
        >
          <IconCursor size={15} /> Selezione <kbd className="text-[0.625rem] text-faint max-md:hidden">V</kbd>
        </button>
        <button
          type="button"
          aria-pressed={tool === "razor"}
          className={toolBtn(tool === "razor")}
          onClick={() => setTool("razor")}
          title="Lama (C): clicca su una clip per tagliarla in due"
        >
          <IconScissors size={15} /> Lama <kbd className="text-[0.625rem] text-faint max-md:hidden">C</kbd>
        </button>
        <button
          type="button"
          className={toolBtn(false)}
          onClick={addText}
          disabled={total <= 0}
          title="Aggiungi un testo al cursore"
        >
          <IconText size={15} /> Testo
        </button>
        <button
          type="button"
          aria-expanded={pickOverlay}
          className={toolBtn(pickOverlay)}
          onClick={() => setPickOverlay((x) => !x)}
          disabled={total <= 0 || allClips.length === 0}
          title="Sovrapponi una clip del progetto (picture-in-picture)"
        >
          <IconFilm size={15} /> Overlay
        </button>
        <button
          type="button"
          aria-expanded={pickShape}
          className={toolBtn(pickShape)}
          onClick={() => setPickShape((x) => !x)}
          disabled={total <= 0}
          title="Frecce, cerchi, barre, stelle ed emoji sopra il montaggio"
        >
          <IconShapes size={15} /> Forme
        </button>
        <button
          type="button"
          aria-expanded={audioDialog}
          className={toolBtn(audioDialog)}
          onClick={() => setAudioDialog((x) => !x)}
          disabled={total <= 0}
          title="Voce fuori campo o effetto sonoro"
        >
          <IconVolume size={15} /> Audio
        </button>
        <span className="mx-1 h-5 w-px shrink-0 bg-line-strong" />
        <button
          type="button"
          className={toolBtn(false)}
          onClick={splitHere}
          disabled={!current}
          title="Dividi la clip sotto il cursore (Ctrl+K)"
        >
          Dividi al cursore
        </button>
        <button
          type="button"
          className={toolBtn(false)}
          onClick={rippleDelete}
          disabled={!sel && !layerSel}
          title="Elimina la clip selezionata e chiudi il vuoto (Canc)"
        >
          Elimina con chiusura
        </button>
        <button
          type="button"
          className={toolBtn(false)}
          disabled={!sel}
          onClick={() => {
            if (!sel) return;
            const id = r.duplicateSegment(sel.id);
            if (id) setSelId(id);
          }}
          title="Duplica la clip selezionata"
        >
          Duplica
        </button>
        <span className="mx-1 h-5 w-px shrink-0 bg-line-strong" />
        <button
          type="button"
          className={toolBtn(false)}
          onClick={r.undo}
          disabled={!r.canUndo}
          title="Annulla (Ctrl+Z)"
        >
          ↶ Annulla
        </button>
        <button
          type="button"
          className={toolBtn(false)}
          onClick={r.redo}
          disabled={!r.canRedo}
          title="Ripeti (Ctrl+Maiusc+Z)"
        >
          ↷ Ripeti
        </button>
        <span className="mx-1 h-5 w-px shrink-0 bg-line-strong" />
        <button
          type="button"
          aria-pressed={snap}
          className={toolBtn(snap)}
          onClick={() => setSnap((x) => !x)}
          title="Aggancio ai punti di montaggio (S)"
        >
          🧲 Aggancio
        </button>
        <span className="ml-auto flex min-w-0 flex-wrap items-center gap-1 max-md:flex-nowrap">
          <button
            type="button"
            className={toolBtn(false)}
            onClick={() => zoomBy(1 / 1.4)}
            aria-label="Zoom indietro"
            title="Zoom indietro (−)"
          >
            −
          </button>
          <input
            type="range"
            aria-label="Zoom della timeline"
            min={2}
            max={400}
            value={Math.round(pps)}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-28 min-w-0 accent-accent max-md:hidden"
          />
          <button
            type="button"
            className={toolBtn(false)}
            onClick={() => zoomBy(1.4)}
            aria-label="Zoom avanti"
            title="Zoom avanti (+)"
          >
            +
          </button>
          <button
            type="button"
            className={toolBtn(zoom === null)}
            onClick={() => setZoom(null)}
            title="Adatta la timeline alla finestra (\)"
          >
            Adatta
          </button>
          <span className="relative max-md:hidden">
            <button type="button" aria-expanded={help} className={toolBtn(help)} onClick={() => setHelp((x) => !x)}>
              ⌨ Scorciatoie
            </button>
            {help && (
              <div
                role="dialog"
                aria-label="Scorciatoie da tastiera"
                className="absolute right-0 bottom-11 z-30 w-[23.75rem] rounded-xl border border-line-strong bg-raised p-3 shadow-2xl"
              >
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[0.8125rem]">
                  {SHORTCUTS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt>
                        <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-sans text-[0.6875rem] whitespace-nowrap">
                          {k}
                        </kbd>
                      </dt>
                      <dd className="text-muted">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </span>
        </span>
      </div>

      <div ref={wrap} className="max-md:order-3">
        <Timeline
          reel={reel}
          starts={times.starts}
          edits={times.edits}
          total={total}
          t={t}
          onSeek={(x) => {
            play.setRate(0);
            play.seek(x);
          }}
          pps={pps}
          tool={tool}
          snap={snap}
          selId={sel?.id ?? null}
          onSelect={selectClip}
          transitions={transitions}
          titles={titles}
          music={music}
          texts={texts}
          selTextId={selTextId}
          onSelectText={selectText}
          overlays={overlays}
          selOverlayId={selOverlayId}
          onSelectOverlay={selectOverlay}
          audios={audios}
          selAudioId={selAudioId}
          onSelectAudio={selectAudio}
          shapes={shapes}
          selShapeId={selShapeId}
          onSelectShape={selectShape}
        />
      </div>
      {pickShape && <ShapeAdd t={t} onClose={() => setPickShape(false)} onAdd={addShape} />}
      {pickOverlay && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center"
          onClick={() => setPickOverlay(false)}
        >
          <div
            role="dialog"
            aria-label="Scegli la clip da sovrapporre"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[70vh] w-full max-w-md flex-col gap-2 rounded-t-2xl border border-line-strong bg-raised p-4 shadow-2xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[0.9375rem] font-semibold">Sovrapponi una clip</h2>
              <button
                type="button"
                aria-label="Chiudi"
                onClick={() => setPickOverlay(false)}
                className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-white/10"
              >
                <IconClose size={18} />
              </button>
            </div>
            <p className="text-xs text-muted">
              Compare in un riquadro sopra il montaggio, da {timecode(t)}. Poi la sposti sul monitor.
            </p>
            <div className="grid grid-cols-2 gap-2 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              {allClips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => addOverlay(c.id)}
                  className="flex flex-col gap-1 rounded-xl p-1.5 text-left hover:bg-white/10"
                >
                  <span className="aspect-video w-full rounded-lg" style={{ background: thumb(c) }} />
                  <span className="truncate text-[0.8125rem] font-medium">{c.name}</span>
                  <span className="text-[0.6875rem] text-faint tabular-nums">{formatTime(c.seconds)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {audioDialog && (
        <AudioAdd
          t={recording ?? t}
          count={audios.length}
          onClose={() => setAudioDialog(false)}
          onRecordStart={() => {
            haptic("success");
            recordFrom.current = t;
            setRecording(t);
            play.setRate(1);
          }}
          onRecordEnd={() => {
            setRecording(null);
            play.setRate(0);
          }}
          onAdd={async (file, name, track, recorded) => {
            const at = recorded ? recordFrom.current : t;
            const id = await r.addAudio(file, name, track, at, total);
            setAudioDialog(false);
            if (id) haptic("success");
            if (id) setSelAudioId(id);
          }}
        />
      )}
      <TitlesMusic />
    </main>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink, PageTitle } from "@/components/ui";
import { IconExpand, IconPause, IconPlay, IconSparkle, IconVolume } from "@/components/icons";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";
import { signedUrls } from "@/lib/supabase/clips";
import { reelTimes, transitionFrame } from "@/lib/transitions";
import { segmentFilter } from "@/lib/segments";
import { clipFrame, frameFilter, frameTransform, fxOverlays } from "@/lib/effects";
import { FxOverlay } from "@/components/fx-overlay";
import { titleOpacity } from "@/lib/titles";
import { fitBox, TextLayersView } from "@/components/text-layers-view";
import { OverlayLayersView } from "@/components/overlay-layers-view";
import { ShapeLayersView } from "@/components/shape-layers-view";
import { AudioLayersPlayer } from "@/components/audio-layers-player";
import { duckAt } from "@/lib/audio-layers";
import { FORMATS, formatInfo, useReelFormat } from "@/lib/reel-format";
import { freeRotation } from "@/lib/pwa";
import { newSeed, useAiEnabled, useCaptions, usePace } from "@/lib/pace";
import { useMe } from "@/lib/me";
import { limitsOf } from "@/lib/plans";

export function Player() {
  const {
    reel,
    version,
    projectName,
    projectId,
    mode,
    transitions,
    titles,
    music,
    texts,
    overlays,
    audios,
    shapes,
    allClips,
    generate,
    generating,
    selected,
    saveToHistory,
  } = useReel();
  const [pace] = usePace();
  const [aiChosen] = useAiEnabled();
  const { me } = useMe();
  // Analisi AI solo con i piani premium (Pro e Studio).
  const ai = aiChosen && (!me || limitsOf(me.plan).ai);
  const [captions] = useCaptions();
  const [format, setFormat] = useReelFormat(projectId);
  const ratio = formatInfo(format).ratio;
  /** Schermo intero nel formato del reel: l'unica fase in cui il telefono può ruotare. */
  const [full, setFull] = useState(false);
  const musicRef = useRef<HTMLAudioElement>(null);
  const [cur, setCur] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [videoError, setVideoError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const nextRef = useRef<HTMLVideoElement>(null);
  /** Indice del segmento per cui è già stato gestito lo stacco (evita doppi passaggi). */
  const endedFor = useRef(-1);
  const onEndedRef = useRef<() => void>(() => {});
  /** True quando il cambio di clip avviene da solo, alla fine di quella precedente. */
  const autoAdvance = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const wraps = useRef(new Map<string, HTMLDivElement>());
  const flashRef = useRef<HTMLDivElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  /** Velo bianco della transizione in corso, sommato a quello delle animazioni. */
  const trFlash = useRef(0);
  const live = mode === "live";

  const times = reelTimes(
    reel.map((c) => c.seconds),
    reel.map((c) => transitions[c.id] ?? "taglio"),
  );
  const total = Math.round(times.total);
  const index = Math.min(cur, Math.max(reel.length - 1, 0));
  const clip = reel[index];
  const start = times.starts[index] ?? 0;
  const kind = clip ? (transitions[clip.id] ?? "taglio") : "taglio";
  const now = start + Math.min(elapsed, clip?.seconds ?? 0);
  const fades = titleOpacity(now, times.total);

  // Livelli di testo: il tempo si legge dal video a ogni fotogramma, così le animazioni sono fluide.
  const screenRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = screenRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScreen({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [textT, setTextT] = useState(0);
  const hasTexts = texts.length > 0 || overlays.length > 0 || audios.length > 0 || shapes.length > 0;
  useEffect(() => {
    if (!hasTexts || !clip) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      const local = v && live ? Math.max(0, (v.currentTime - clip.seg.in) / clip.seg.speed) : elapsed;
      setTextT(start + Math.min(local, clip.seconds));
      if (playing) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasTexts, clip, start, playing, live, elapsed]);

  // Musica: segue la posizione nel reel e sfuma negli ultimi due secondi.
  useEffect(() => {
    const a = musicRef.current;
    if (!a || !music?.url) return;
    if (!playing) {
      a.pause();
      return;
    }
    if (Math.abs(a.currentTime - now) > 0.35 && now < (a.duration || Infinity)) a.currentTime = now;
    const fade = Math.max(0, Math.min(1, (times.total - now) / 2));
    a.volume = muted ? 0 : music.volume * fade * duckAt(audios, now);
    if (a.paused) void a.play().catch(() => {});
  }, [playing, now, music, muted, times.total, audios]);

  const src = live && clip?.storagePath ? videoUrls[clip.storagePath] : undefined;
  const overlayPaths = overlays.map((l) => allClips.find((c) => c.id === l.clipId)?.storagePath);
  const paths = live
    ? [
        ...new Set(
          [...reel.map((c) => c.storagePath), ...overlayPaths, ...audios.map((l) => l.path)].filter(
            (p): p is string => !!p,
          ),
        ),
      ]
    : [];
  const pathsKey = paths.join("|");

  // In modalità live servono URL firmati per i video privati del bucket.
  useEffect(() => {
    if (!pathsKey) return;
    let cancelled = false;
    signedUrls(pathsKey.split("|"))
      .then((u) => !cancelled && setVideoUrls(u))
      .catch((e) => !cancelled && setVideoError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [pathsKey]);

  // Riproduzione reale: segue lo stato playing e riparte a ogni cambio di clip.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else {
      v.pause();
      nextRef.current?.pause();
    }
  }, [playing, src]);

  const seg = clip?.seg;
  const segIn = seg?.in ?? 0;
  const segOut = seg?.out ?? 0;
  const speed = seg?.speed ?? 1;
  const segVolume = seg?.volume ?? 1;
  const color = seg ? segmentFilter(seg) : "";

  // Mentre parla la voce fuori campo, l'audio della clip scende.
  const duck = audios.length ? duckAt(audios, textT) : 1;
  useEffect(() => {
    const v = videoRef.current;
    if (v && audios.length) v.volume = Math.min(1, segVolume * duck);
  }, [duck, segVolume, audios.length]);

  // Se l'utente salta a una clip, si riparte dal suo attacco e senza effetti di transizione rimasti.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!autoAdvance.current) v.currentTime = segIn;
    autoAdvance.current = false;
    Object.assign(v.style, { transform: "", opacity: "", filter: color, visibility: "" });
    v.playbackRate = speed;
    v.volume = segVolume;
  }, [index, src, segIn, speed, segVolume, color]);

  // Fine del segmento: allo stacco si passa al successivo (il video può continuare oltre).
  useEffect(() => {
    if (!live || !playing) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      if (v && v.currentTime >= segOut - 0.04) onEndedRef.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live, playing, segOut, index]);

  // Transizioni: negli ultimi istanti del segmento parte anche il successivo e i due si fondono.
  const overlap = times.overlaps[index] ?? 0;
  const next = reel[index + 1];
  useEffect(() => {
    if (!live || !playing || kind === "taglio" || overlap <= 0 || !next) return;
    const nextColor = segmentFilter(next.seg);
    const segSeconds = (segOut - segIn) / speed;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      const n = nextRef.current;
      if (!v || !n) return;
      const t = (v.currentTime - segIn) / speed;
      const p = Math.min(1, Math.max(0, (t - (segSeconds - overlap)) / overlap));
      if (p <= 0) return;
      if (n.paused) {
        n.playbackRate = next.seg.speed;
        n.play().catch(() => {});
      }
      const f = transitionFrame(kind, p);
      const blur = f.blur * (stageRef.current?.clientWidth ?? 0);
      const withFx = (c: string) =>
        [c, blur ? `blur(${blur}px)` : "", f.hue ? `hue-rotate(${f.hue}deg)` : ""].filter(Boolean).join(" ");
      Object.assign(v.style, {
        transform: `translateX(${f.outX * 100}%) scale(${f.outScale}) rotate(${f.outRotate}deg)`,
        opacity: String(f.outOpacity),
        filter: withFx(color),
      });
      Object.assign(n.style, {
        visibility: "visible",
        opacity: String(f.inOpacity),
        transform: `translateX(${f.inX * 100}%) scale(${f.inScale}) rotate(${f.inRotate}deg)`,
        filter: withFx(nextColor),
      });
      trFlash.current = f.flash;
      if (blackRef.current) blackRef.current.style.opacity = String(f.black);
      v.volume = segVolume * (1 - p);
      n.volume = next.seg.volume * p;
    };
    raf = requestAnimationFrame(tick);
    const black = blackRef.current;
    return () => {
      cancelAnimationFrame(raf);
      trFlash.current = 0;
      if (black) black.style.opacity = "0";
    };
  }, [live, playing, kind, index, overlap, next, segIn, segOut, speed, segVolume, color]);

  // Animazioni di entrata, uscita e continue: seguono il tempo reale dei video, fotogramma per fotogramma.
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      let flash = 0;
      const width = stageRef.current?.clientWidth ?? 0;
      for (const [c, el] of [
        [clip, videoRef.current],
        [next, nextRef.current],
      ] as const) {
        const wrap = c && wraps.current.get(c.id);
        if (!c || !wrap || !el) continue;
        const f = clipFrame(c.seg, Math.max(0, (el.currentTime - c.seg.in) / c.seg.speed), c.seconds);
        wrap.style.transform = frameTransform(f);
        wrap.style.opacity = f.opacity === 1 ? "" : String(f.opacity);
        wrap.style.filter = frameFilter(f, width);
        if (c === clip || !el.paused) flash = Math.max(flash, f.flash);
      }
      if (flashRef.current) flashRef.current.style.opacity = String(Math.max(flash, trFlash.current));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live, clip, next]);

  const goTo = (i: number, auto = false) => {
    autoAdvance.current = auto;
    endedFor.current = -1;
    setCur(i);
    setElapsed(0);
    setVideoError(null);
  };

  const onEnded = () => {
    if (endedFor.current === index) return;
    endedFor.current = index;
    // Alla fine del reel si torna alla prima clip, pronti a ripartire.
    if (index + 1 < reel.length) goTo(index + 1, true);
    else {
      setPlaying(false);
      goTo(0);
    }
  };

  useEffect(() => {
    onEndedRef.current = onEnded;
  });

  const turn = (r: number) => freeRotation(r > 1 ? "landscape" : "portrait");
  const leaveFull = () => {
    setFull(false);
    freeRotation(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  const fullscreen = () => {
    if (full) return leaveFull();
    setFull(true);
    // Il verso si blocca solo dopo l'ingresso in schermo intero (Android); dove non c'è (iPhone) basta la rotazione libera.
    const el = stageRef.current;
    if (el?.requestFullscreen)
      el.requestFullscreen().then(
        () => turn(ratio),
        () => turn(ratio),
      );
    else turn(ratio);
  };
  const nextFormat = () => {
    const f = FORMATS[(FORMATS.findIndex((x) => x.id === format) + 1) % FORMATS.length];
    setFormat(f.id);
    if (full) turn(f.ratio);
  };

  // Uscita con il tasto Indietro, Esc o il gesto di sistema: si torna al verticale.
  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      if (document.fullscreenElement) return;
      setFull(false);
      freeRotation(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setFull(false);
      freeRotation(null);
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);
  useEffect(() => () => freeRotation(null), []);

  /** In schermo intero si vede il fotogramma del formato scelto, come nel file esportato. */
  const frame = full && screen.w > 0 ? fitBox(screen.w, screen.h, ratio) : null;
  const layerBox = frame ?? fitBox(screen.w, screen.h);

  // Senza video (modalità demo) la riproduzione è simulata: un secondo alla volta.
  useEffect(() => {
    if (live || !playing || !clip) return;
    const t = setTimeout(() => {
      if (elapsed + 1 < clip.seconds) setElapsed(elapsed + 1);
      else if (index + 1 < reel.length) {
        setCur(index + 1);
        setElapsed(0);
      } else {
        setPlaying(false);
        setElapsed(clip.seconds);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [live, playing, elapsed, clip, index, reel.length]);

  if (!clip) {
    return (
      <main className="flex flex-col gap-6 px-8 py-7">
        <PageTitle title="Nessun reel" />
        <ButtonLink href="/generatore" variant="primary" className="self-start">
          Vai al Generatore
        </ButtonLink>
      </main>
    );
  }

  return (
    <main data-haptics className="flex flex-1 flex-col gap-5 px-7 py-6 max-md:gap-4 max-md:px-4 max-md:py-4">
      <PageTitle eyebrow={`${reel.length} clip · ${formatTime(total)}`} title={`${projectName} · versione ${version}`}>
        <Button
          disabled={!!generating || selected.length === 0}
          title="Un altro montaggio con le stesse clip"
          onClick={() => {
            setPlaying(false);
            goTo(0);
            void generate({ seed: newSeed(), pace, ai, captions: captions === "off" ? null : captions }).then(() =>
              saveToHistory("generato"),
            );
          }}
        >
          <IconSparkle size={16} /> {generating ? "Rigenerazione…" : "Rigenera"}
        </Button>
        <ButtonLink href="/editor">Apri nell&apos;Editor</ButtonLink>
        <ButtonLink href="/esporta" variant="primary">
          Esporta
        </ButtonLink>
      </PageTitle>

      {/* Sul telefono i comandi stanno sotto il video, così non coprono l'immagine e i titoli. */}
      <div
        ref={stageRef}
        data-full={full || undefined}
        className={
          full
            ? "fixed inset-0 z-[90] flex flex-col overflow-hidden bg-black"
            : "relative flex flex-1 flex-col overflow-hidden rounded-2xl bg-black md:min-h-[26.25rem] max-md:flex-none"
        }
      >
        <div
          ref={screenRef}
          className={full ? "relative flex-1" : "relative flex-1 max-md:aspect-[4/5] max-md:flex-none"}
        >
          <div
            aria-label={full ? `Fotogramma ${format}` : undefined}
            className={`absolute overflow-hidden ${frame ? "" : "inset-0"}`}
            style={{ ...(frame ?? {}), ...(src ? {} : { background: thumb(clip) }) }}
          >
            {/* Clip corrente e successiva: la successiva resta nascosta e si precarica, così il passaggio non ha pause. */}
            {[clip, reel[index + 1]].map((c, k) => {
              const url = c?.storagePath ? videoUrls[c.storagePath] : undefined;
              if (!live || !c || !url) return null;
              const current = k === 0;
              return (
                // Il contenitore porta le animazioni della clip; il video le transizioni.
                <div
                  key={c.id}
                  ref={(el) => {
                    if (el) wraps.current.set(c.id, el);
                    else wraps.current.delete(c.id);
                  }}
                  className="absolute inset-0"
                >
                  <video
                    ref={current ? videoRef : nextRef}
                    src={url}
                    poster={c.thumbUrl}
                    muted={muted}
                    playsInline
                    preload="auto"
                    aria-hidden={!current}
                    className={`absolute inset-0 size-full ${full ? "object-cover" : "object-contain"} ${current ? "" : "invisible"}`}
                    onClick={current ? () => setPlaying((p) => !p) : undefined}
                    onLoadedData={(e) => {
                      if (current && playing) e.currentTarget.play().catch(() => setPlaying(false));
                    }}
                    onLoadedMetadata={(e) => {
                      // Il segmento successivo si prepara dal suo attacco, con la sua velocità e il suo colore.
                      if (!current) {
                        e.currentTarget.currentTime = c.seg.in;
                        e.currentTarget.playbackRate = c.seg.speed;
                        e.currentTarget.style.filter = segmentFilter(c.seg);
                      }
                    }}
                    onTimeUpdate={
                      current
                        ? (e) => setElapsed(Math.max(0, (e.currentTarget.currentTime - c.seg.in) / c.seg.speed))
                        : undefined
                    }
                    onEnded={current ? onEnded : undefined}
                    onError={current ? () => setVideoError("Video non riproducibile in questo browser") : undefined}
                  />
                  {/* Veli degli effetti continui; la clip in arrivo li mostra quando diventa quella corrente. */}
                  {current && <FxOverlay overlays={fxOverlays(c.seg.fx)} />}
                </div>
              );
            })}
            {live && clip.storagePath && !src && !videoError && (
              <span className="absolute top-1/2 left-1/2 mt-16 -translate-x-1/2 text-sm text-muted">
                Caricamento video…
              </span>
            )}
            {videoError && (
              <span className="absolute inset-x-0 top-1/2 mt-16 text-center text-sm text-danger">{videoError}</span>
            )}
            <div ref={flashRef} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />
            <div ref={blackRef} aria-hidden className="pointer-events-none absolute inset-0 bg-black opacity-0" />
            {music?.url && <audio ref={musicRef} src={music.url} preload="auto" />}
            <AudioLayersPlayer layers={audios} urls={videoUrls} t={textT} playing={playing} muted={muted} />
            {overlays.length > 0 && screen.w > 0 && (
              <div className="pointer-events-none absolute" style={layerBox}>
                <OverlayLayersView
                  layers={overlays}
                  clips={allClips}
                  urls={videoUrls}
                  t={textT}
                  playing={playing}
                  width={layerBox.width}
                  height={layerBox.height}
                />
              </div>
            )}
            {shapes.length > 0 && screen.w > 0 && (
              <div className="pointer-events-none absolute" style={layerBox}>
                <ShapeLayersView layers={shapes} t={textT} width={layerBox.width} height={layerBox.height} />
              </div>
            )}
            {texts.length > 0 && screen.w > 0 && (
              <div className="pointer-events-none absolute" style={layerBox}>
                <TextLayersView layers={texts} t={textT} width={layerBox.width} height={layerBox.height} />
              </div>
            )}
            {titles.enabled && fades.open > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 flex h-1/2 flex-col items-center justify-end gap-2 bg-gradient-to-t from-black/60 to-transparent pb-[12%] text-center"
                style={{ opacity: fades.open }}
              >
                <span className="max-w-[90%] truncate text-[clamp(1.375rem,4vw,3rem)] font-extrabold tracking-wide drop-shadow-lg">
                  {titles.title.toUpperCase()}
                </span>
                <span className="max-w-[90%] truncate text-[clamp(0.6875rem,1.4vw,1rem)] font-semibold tracking-[0.14em]">
                  {titles.subtitle.toUpperCase()}
                </span>
              </div>
            )}
            {titles.enabled && fades.close > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-center"
                style={{ opacity: fades.close }}
              >
                <span className="text-[clamp(1.25rem,3.4vw,2.5rem)] font-extrabold">{titles.title}</span>
                <span className="text-[clamp(0.75rem,1.6vw,1.125rem)]">{titles.contacts}</span>
              </div>
            )}
          </div>
          <div className="absolute top-5 left-6 flex max-w-[calc(100%-2rem)] gap-2 text-xs max-md:top-3 max-md:left-3">
            <span className="rounded-md bg-black/50 px-2.5 py-1 font-bold backdrop-blur">
              Clip {index + 1} di {reel.length}
            </span>
            <span className="truncate rounded-md bg-black/50 px-2.5 py-1 font-medium backdrop-blur">{clip.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pausa" : "Riproduci"}
            className={`absolute top-1/2 left-1/2 flex size-20 -translate-1/2 max-md:size-16 items-center justify-center rounded-full border border-white/35 bg-black/40 text-white backdrop-blur-md transition-opacity ${src && playing ? "opacity-0 hover:opacity-100 focus-visible:opacity-100" : ""}`}
          >
            {playing ? <IconPause size={30} /> : <IconPlay size={30} />}
          </button>
        </div>
        <div
          className={
            full
              ? "absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/85 to-transparent px-5 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))]"
              : "flex flex-col gap-3 px-5 pb-4 md:absolute md:inset-x-0 md:bottom-0 md:bg-gradient-to-t md:from-black/85 md:to-transparent md:pt-10 max-md:px-4 max-md:pt-3 max-md:pb-3"
          }
        >
          <div className="flex h-1.5 gap-1">
            {reel.map((c, i) => {
              const fill = i < index ? 1 : i === index ? Math.min(1, elapsed / Math.max(1, c.seconds)) : 0;
              return (
                <div key={c.id} className="overflow-hidden rounded-full bg-white/25" style={{ flex: c.seconds }}>
                  <div className="h-full bg-accent-soft" style={{ width: `${fill * 100}%` }} />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[0.8125rem]">
            <span className="font-medium tabular-nums">
              {formatTime(Math.min(total, Math.floor(start + Math.min(elapsed, clip.seconds))))} / {formatTime(total)}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                aria-label={muted ? "Attiva audio" : "Disattiva audio"}
                aria-pressed={muted}
                onClick={() => setMuted((m) => !m)}
                className={`flex size-11 items-center justify-center rounded-lg ${muted ? "bg-white/25 text-faint" : "bg-white/10"}`}
              >
                <IconVolume size={18} />
              </button>
              <button
                type="button"
                aria-label={`Formato: ${formatInfo(format).label} ${format}. Tocca per cambiarlo`}
                title="Formato dello schermo intero e dell'esportazione"
                onClick={nextFormat}
                className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold tabular-nums"
              >
                <span
                  aria-hidden
                  className="rounded-[0.1875rem] border-[1.5px] border-current"
                  style={{ width: formatInfo(format).w / 3.2, height: formatInfo(format).h / 3.2 }}
                />
                {format}
              </button>
              <button
                type="button"
                aria-label={full ? "Esci dallo schermo intero" : "Schermo intero"}
                aria-pressed={full}
                onClick={fullscreen}
                className="flex size-11 items-center justify-center rounded-lg bg-white/10"
              >
                <IconExpand size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(9.375rem,1fr))] gap-3 max-md:-mx-4 max-md:flex max-md:snap-x max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[scrollbar-width:none]">
        {reel.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-current={i === index}
            onClick={() => goTo(i)}
            className={`overflow-hidden rounded-xl border-2 bg-card text-left max-md:w-36 max-md:shrink-0 max-md:snap-start ${i === index ? "border-accent" : "border-transparent"}`}
          >
            <div className="h-16" style={{ background: thumb(c) }} />
            <div className="flex justify-between gap-1.5 px-2.5 py-2 text-xs">
              <span className="truncate font-medium">{c.name}</span>
              <span className="text-faint">{formatTime(c.seconds)}</span>
            </div>
          </button>
        ))}
      </div>
    </main>
  );
}

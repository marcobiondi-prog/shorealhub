"use client";

import { useEffect, useRef, useState } from "react";
import { ButtonLink, PageTitle } from "@/components/ui";
import { IconExpand, IconPause, IconPlay, IconVolume } from "@/components/icons";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";
import { signedUrls } from "@/lib/supabase/clips";

export function Player() {
  const { reel, version, projectName, mode } = useReel();
  const [cur, setCur] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [videoError, setVideoError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const live = mode === "live";

  const total = reel.reduce((t, c) => t + c.seconds, 0);
  const index = Math.min(cur, Math.max(reel.length - 1, 0));
  const clip = reel[index];
  const start = reel.slice(0, index).reduce((t, c) => t + c.seconds, 0);

  const src = live && clip?.storagePath ? videoUrls[clip.storagePath] : undefined;
  const paths = live ? reel.map((c) => c.storagePath).filter((p): p is string => !!p) : [];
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
    else v.pause();
  }, [playing, src]);

  const goTo = (i: number) => {
    setCur(i);
    setElapsed(0);
    setVideoError(null);
  };

  const onEnded = () => {
    // Alla fine del reel si torna alla prima clip, pronti a ripartire.
    if (index + 1 < reel.length) goTo(index + 1);
    else {
      setPlaying(false);
      goTo(0);
    }
  };

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen?.();
  };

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
    <main className="flex flex-1 flex-col gap-5 px-7 py-6 max-md:px-4">
      <PageTitle
        eyebrow={`${reel.length} clip · ${formatTime(total)}`}
        title={`${projectName} · versione ${version}`}
      >
        <ButtonLink href="/editor">Apri nell&apos;Editor</ButtonLink>
        <ButtonLink href="/esporta" variant="primary">
          Esporta
        </ButtonLink>
      </PageTitle>

      <div
        ref={stageRef}
        className="relative min-h-[420px] flex-1 overflow-hidden rounded-2xl bg-black"
        style={src ? undefined : { background: thumb(clip) }}
      >
        {/* Clip corrente e successiva: la successiva resta nascosta e si precarica, così il passaggio non ha pause. */}
        {[clip, reel[index + 1]].map((c, k) => {
          const url = c?.storagePath ? videoUrls[c.storagePath] : undefined;
          if (!live || !c || !url) return null;
          const current = k === 0;
          return (
            <video
              key={c.id}
              ref={current ? videoRef : undefined}
              src={url}
              poster={c.thumbUrl}
              muted={muted}
              playsInline
              preload="auto"
              aria-hidden={!current}
              className={`absolute inset-0 size-full object-contain ${current ? "" : "invisible"}`}
              onClick={current ? () => setPlaying((p) => !p) : undefined}
              onLoadedData={(e) => {
                if (current && playing) e.currentTarget.play().catch(() => setPlaying(false));
              }}
              onTimeUpdate={current ? (e) => setElapsed(e.currentTarget.currentTime) : undefined}
              onEnded={current ? onEnded : undefined}
              onError={current ? () => setVideoError("Video non riproducibile in questo browser") : undefined}
            />
          );
        })}
        {live && clip.storagePath && !src && !videoError && (
          <span className="absolute top-1/2 left-1/2 mt-16 -translate-x-1/2 text-sm text-muted">Caricamento video…</span>
        )}
        {videoError && (
          <span className="absolute inset-x-0 top-1/2 mt-16 text-center text-sm text-danger">{videoError}</span>
        )}
        <div className="absolute top-5 left-6 flex gap-2 text-xs">
          <span className="rounded-md bg-black/50 px-2.5 py-1 font-bold backdrop-blur">
            Clip {index + 1} di {reel.length}
          </span>
          <span className="rounded-md bg-black/50 px-2.5 py-1 font-medium backdrop-blur">{clip.name}</span>
        </div>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pausa" : "Riproduci"}
          className={`absolute top-1/2 left-1/2 flex size-20 -translate-1/2 items-center justify-center rounded-full border border-white/35 bg-black/40 text-white backdrop-blur-md transition-opacity ${src && playing ? "opacity-0 hover:opacity-100 focus-visible:opacity-100" : ""}`}
        >
          {playing ? <IconPause size={30} /> : <IconPlay size={30} />}
        </button>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/85 to-transparent px-5 pt-10 pb-4">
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
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium tabular-nums">
              {formatTime(Math.floor(start + Math.min(elapsed, clip.seconds)))} / {formatTime(total)}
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
                aria-label="Schermo intero"
                onClick={fullscreen}
                className="flex size-11 items-center justify-center rounded-lg bg-white/10"
              >
                <IconExpand size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {reel.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-current={i === index}
            onClick={() => goTo(i)}
            className={`overflow-hidden rounded-xl border-2 bg-card text-left ${i === index ? "border-accent" : "border-transparent"}`}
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

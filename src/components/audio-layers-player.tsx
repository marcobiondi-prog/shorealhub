"use client";

import { useEffect, useRef } from "react";
import { audioGain, audioSource, type AudioLayer } from "@/lib/audio-layers";

/** Un livello audio: suona solo nella sua durata, allineato all'orologio del montaggio. */
function LayerAudio({
  layer,
  url,
  t,
  playing,
  muted,
}: {
  layer: AudioLayer;
  url: string;
  t: number;
  playing: boolean;
  muted: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const gain = audioGain(layer, t);
  const inside = t >= layer.start && t <= layer.start + layer.dur;
  const source = audioSource(layer, t);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    if (!playing || !inside) {
      if (!a.paused) a.pause();
      return;
    }
    a.volume = muted ? 0 : Math.min(1, gain);
    if (Math.abs(a.currentTime - source) > 0.3) a.currentTime = source;
    if (a.paused) void a.play().catch(() => {});
  }, [playing, inside, gain, source, muted]);
  return <audio ref={ref} src={url} preload="auto" />;
}

/** Voce fuori campo ed effetti sonori, invisibili: solo audio. */
export function AudioLayersPlayer({
  layers,
  urls,
  t,
  playing,
  muted = false,
}: {
  layers: AudioLayer[];
  /** URL per percorso nello storage; in demo il percorso è già un URL locale. */
  urls: Record<string, string>;
  t: number;
  playing: boolean;
  muted?: boolean;
}) {
  return (
    <>
      {layers.map((l) => {
        const url = urls[l.path] ?? (l.path.startsWith("blob:") ? l.path : undefined);
        return url ? <LayerAudio key={l.id} layer={l} url={url} t={t} playing={playing} muted={muted} /> : null;
      })}
    </>
  );
}

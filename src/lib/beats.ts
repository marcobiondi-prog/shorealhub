"use client";

/**
 * Battiti della musica, calcolati nel browser: inviluppo degli attacchi (aumento di energia), tempo per
 * autocorrelazione e fase che fa cadere la griglia sugli attacchi più forti. Gratuito e senza servizi esterni.
 */

export type Beats = {
  bpm: number;
  /** Istanti dei battiti, in secondi. */
  times: number[];
  /** Intensità 0-1 attorno a ogni battito (per mettere le scene dinamiche nei punti forti). */
  energy: number[];
};

const HOP = 512;
const FRAME = 1024;
/** Si analizzano al massimo i primi minuti: bastano per un reel. */
const MAX_SECONDS = 240;

const cache = new Map<string, Promise<Beats | null>>();

/** Battiti del brano all'URL dato; null se il file non si legge o non ha un ritmo riconoscibile. */
export function musicBeats(url: string): Promise<Beats | null> {
  let p = cache.get(url);
  if (!p) {
    p = analyze(url).catch(() => null);
    cache.set(url, p);
  }
  return p;
}

async function analyze(url: string): Promise<Beats | null> {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 22050);
  const audio = await ctx.decodeAudioData(buf);
  return beatsFromSamples(mono(audio), audio.sampleRate);
}

function mono(audio: AudioBuffer) {
  const len = Math.min(audio.length, Math.floor(MAX_SECONDS * audio.sampleRate));
  const out = new Float32Array(len);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < len; i++) out[i] += d[i] / audio.numberOfChannels;
  }
  return out;
}

export function beatsFromSamples(x: Float32Array, sr: number): Beats | null {
  const frames = Math.floor((x.length - FRAME) / HOP);
  if (frames < 200) return null;
  const fps = sr / HOP;
  // Energia (logaritmica) di ogni finestra, sul segnale derivato: mette in risalto gli attacchi.
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const o = f * HOP;
    for (let i = 1; i < FRAME; i++) {
      const d = x[o + i] - 0.97 * x[o + i - 1];
      e += d * d;
    }
    energy[f] = Math.log1p(1000 * (e / FRAME));
  }
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, energy[f] - energy[f - 1]);
  // Si toglie la media mobile: restano solo gli attacchi che spiccano.
  const win = Math.round(fps * 0.5);
  const clean = new Float32Array(frames);
  let acc = 0;
  for (let f = 0; f < frames; f++) {
    acc += onset[f];
    if (f >= win) acc -= onset[f - win];
    clean[f] = Math.max(0, onset[f] - acc / Math.min(f + 1, win));
  }

  // Tempo: autocorrelazione tra 70 e 180 BPM, con preferenza dolce per i tempi più comuni (circa 120).
  const minLag = Math.floor((60 * fps) / 180);
  const maxLag = Math.ceil((60 * fps) / 70);
  let bestLag = 0;
  let bestScore = -Infinity;
  const ac: number[] = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let f = lag; f < frames; f++) s += clean[f] * clean[f - lag];
    ac[lag] = s;
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.6) ** 2);
    if (s * prior > bestScore) {
      bestScore = s * prior;
      bestLag = lag;
    }
  }
  if (bestLag === 0 || bestScore <= 0) return null;
  // Rifinitura sub-campione con una parabola sui vicini.
  const a = ac[bestLag - 1] ?? ac[bestLag];
  const b = ac[bestLag];
  const c = ac[bestLag + 1] ?? ac[bestLag];
  const den = a - 2 * b + c;
  const period = bestLag + (den !== 0 ? (0.5 * (a - c)) / den : 0);

  // Fase: lo scostamento che fa cadere la griglia sugli attacchi più forti.
  let bestPhase = 0;
  let phaseScore = -Infinity;
  for (let ph = 0; ph < period; ph++) {
    let s = 0;
    for (let t = ph; t < frames; t += period) s += clean[Math.round(t)] ?? 0;
    if (s > phaseScore) {
      phaseScore = s;
      bestPhase = ph;
    }
  }

  const times: number[] = [];
  for (let t = bestPhase; t < frames; t += period) times.push(t / fps);
  if (times.length < 8) return null;
  // Intensità attorno a ogni battito, normalizzata sul brano.
  const raw = times.map((t) => {
    const f0 = Math.floor(t * fps);
    const f1 = Math.min(frames, Math.floor(f0 + period));
    let s = 0;
    for (let f = f0; f < f1; f++) s += energy[f];
    return s / Math.max(1, f1 - f0);
  });
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  return {
    bpm: Math.round(((60 * fps) / period) * 10) / 10,
    times,
    energy: raw.map((v) => (hi > lo ? (v - lo) / (hi - lo) : 0.5)),
  };
}

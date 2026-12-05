/**
 * Tracce audio aggiuntive: voce fuori campo (A2) ed effetti sonori (A3), sopra l'audio delle clip e la musica.
 * Le stesse regole valgono per monitor dell'Editor, Player ed esportazione.
 */

export type AudioTrack = "voce" | "effetti";

export type AudioLayer = {
  id: string;
  /** Percorso nello storage (o URL locale in modalità demo). */
  path: string;
  name: string;
  track: AudioTrack;
  /** Inizio nel reel, in secondi. */
  start: number;
  dur: number;
  /** Punto del file da cui parte, in secondi. */
  from: number;
  /** Durata del file. */
  length: number;
  /** Volume 0-2 (oltre 1 amplifica). */
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Abbassa audio delle clip e musica mentre suona. */
  duck: boolean;
};

export const TRACKS: { id: AudioTrack; label: string; short: string }[] = [
  { id: "voce", label: "A2 · Voce", short: "A2" },
  { id: "effetti", label: "A3 · Effetti", short: "A3" },
];

export const MIN_AUDIO = 0.3;
/** Volume del resto del mix mentre parla la voce. */
export const DUCK_LEVEL = 0.3;
/** Durata delle rampe di abbassamento, in secondi. */
export const DUCK_RAMP = 0.3;

export function newAudioLayer(
  path: string,
  name: string,
  track: AudioTrack,
  start: number,
  total: number,
  length: number,
): AudioLayer {
  const dur = Math.max(MIN_AUDIO, Math.min(length, Math.max(MIN_AUDIO, total - start)));
  return {
    id: `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    path,
    name,
    track,
    start: Math.max(0, Math.min(start, Math.max(0, total - dur))),
    dur,
    from: 0,
    length,
    volume: 1,
    fadeIn: 0,
    fadeOut: track === "effetti" ? 0 : 0.2,
    duck: track === "voce",
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Volume del livello all'istante `t` del reel (dissolvenze comprese); 0 fuori dalla sua durata. */
export function audioGain(l: AudioLayer, t: number) {
  const local = t - l.start;
  if (local < 0 || local > l.dur) return 0;
  const fin = l.fadeIn > 0 ? clamp01(local / l.fadeIn) : 1;
  const fout = l.fadeOut > 0 ? clamp01((l.dur - local) / l.fadeOut) : 1;
  return l.volume * Math.min(fin, fout);
}

/** Intervalli in cui la voce abbassa il resto del mix, uniti quando si sovrappongono. */
export function duckIntervals(layers: AudioLayer[]): [number, number][] {
  const list = layers
    .filter((l) => l.duck)
    .map((l) => [l.start, l.start + l.dur] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of list) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + DUCK_RAMP * 2) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Fattore (DUCK_LEVEL-1) per audio delle clip e musica all'istante `t`. */
export function duckAt(layers: AudioLayer[], t: number) {
  let f = 1;
  for (const [a, b] of duckIntervals(layers)) {
    const into = clamp01((t - (a - DUCK_RAMP)) / DUCK_RAMP);
    const out = clamp01((b + DUCK_RAMP - t) / DUCK_RAMP);
    f = Math.min(f, 1 - (1 - DUCK_LEVEL) * Math.min(into, out));
  }
  return f;
}

/** Istante del file da riprodurre all'istante `t` del reel. */
export const audioSource = (l: AudioLayer, t: number) => l.from + Math.max(0, Math.min(l.dur, t - l.start));

export function parseAudioLayers(raw: unknown): AudioLayer[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.path !== "string") return [];
    const length = Math.max(MIN_AUDIO, num(o.length, 1));
    return [
      {
        id: o.id,
        path: o.path,
        name: typeof o.name === "string" ? o.name.slice(0, 80) : "Audio",
        track: o.track === "effetti" ? "effetti" : "voce",
        start: Math.max(0, num(o.start, 0)),
        dur: Math.max(MIN_AUDIO, num(o.dur, length)),
        from: Math.max(0, num(o.from, 0)),
        length,
        volume: Math.max(0, Math.min(2, num(o.volume, 1))),
        fadeIn: Math.max(0, Math.min(5, num(o.fadeIn, 0))),
        fadeOut: Math.max(0, Math.min(5, num(o.fadeOut, 0))),
        duck: o.duck === true,
      },
    ];
  });
}

/** Durata di un file audio, letta dal browser. */
export function audioDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => {
      // Le registrazioni WebM non dichiarano la durata: la si scopre saltando in fondo.
      if (Number.isFinite(a.duration)) return resolve(a.duration);
      a.ontimeupdate = () => {
        a.ontimeupdate = null;
        resolve(a.duration);
      };
      a.currentTime = 1e9;
    };
    a.onerror = () => reject(new Error("File audio non leggibile"));
    a.src = url;
  });
}

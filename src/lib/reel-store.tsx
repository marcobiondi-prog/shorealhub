"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clips as demoClips, type Clip } from "./data";
import { isSupabaseConfigured } from "./supabase/env";
import { getBrowserSupabase } from "./supabase/client";
import {
  deleteClip,
  getOrCreateProject,
  latestReelVersion,
  listClips,
  removeMusic as removeMusicFile,
  updateProject,
  uploadMusic as uploadMusicFile,
  uploadProjectAudio,
  saveReelVersion,
  setClipExcluded,
  signedUrls,
  updateProjectLength,
  updateProjectPreset,
  uploadClip,
  type UploadStep,
  saveClipCurve,
  saveClipAnalysis,
  setClipTags,
  listSavedVersions,
  unmarkSavedVersion,
} from "./supabase/clips";
import type { ClipRow, ProjectRow, ReelVersionRow, TimelineEntry } from "./supabase/types";
import {
  parseSavedMark,
  tagsWithWork,
  visibleTags,
  workFromTags,
  type SavedKind,
  type SavedMark,
  type Work,
} from "./history";
import { readFormat } from "./reel-format";
import type { AspectId } from "./export";
import { reelTimes, type Transition } from "./transitions";
import {
  fromTimeline,
  MIN_SEGMENT,
  newSegmentId,
  segmentSeconds,
  toTimeline,
  wholeClip,
  type Segment,
} from "./segments";
import type { Titles } from "./titles";
import { newTextLayer, parseTextLayers, type TextLayer } from "./text-layers";
import { newOverlay, parseOverlays, type OverlayLayer } from "./overlays";
import { newShapeLayer, parseShapeLayers, type ShapeKind, type ShapeLayer } from "./shapes";
import { audioDuration, newAudioLayer, parseAudioLayers, type AudioLayer, type AudioTrack } from "./audio-layers";
import { useMe } from "./me";
import { friendlyError, sentence } from "./errors";
import { MAX_UPLOAD_BYTES } from "./compress";
import { presetById, type PresetId } from "./presets";
import { autoReel, type Pace } from "./autoreel";
import { musicBeats } from "./beats";
import { uploadsGoToDrive } from "./google/drive";
import { currentStorage, formatBytes, refreshStorage, setStorageUsage, STORAGE_QUOTA } from "./storage-usage";
import { NO_ANIM } from "./effects";
import { isAutoText, lowerThirds, type CaptionLang } from "./lower-thirds";
import { aiColumns, analyzeImage, categoryBonus, demoAi, loadVision, parseAi, AI_MODEL_MB } from "./vision-ai";
import { isPhoto } from "./photo-video";
import { curveFromUrl, demoCurve, parseCurve } from "./moments";

export type ReelLength = 30 | 60 | 90;

/** Caricamento in corso: indice del file (da 0), numero di file, nome e fase. */
export type UploadProgress = { index: number; count: number; name: string; compressed: boolean; step: UploadStep };

/** Percentuale complessiva (0-1) di un caricamento: fasi pesate per durata tipica, file dopo file. */
export function uploadPercent(u: UploadProgress) {
  const { stage, progress } = u.step;
  const [compress, analyze] = u.compressed ? [0.6, 0.1] : [0, 0.1];
  const file =
    stage === "compress" || stage === "photo"
      ? progress * compress
      : stage === "analyze"
        ? compress + progress * analyze
        : compress + analyze + progress * (1 - compress - analyze);
  return (u.index + file) / u.count;
}

type ReelState = {
  /** Id delle clip escluse dall'utente. */
  excluded: string[];
  length: ReelLength;
  /** Preset di categoria usato per generare. */
  preset: PresetId;
  /** Segmenti del reel, nell'ordine della timeline. */
  segments: Segment[];
  /** Transizione in uscita di ogni segmento del reel (assente = taglio). */
  transitions: Record<string, Transition>;
  /** Livelli di testo sopra il video. */
  texts: TextLayer[];
  /** Overlay video sopra il montaggio. */
  overlays: OverlayLayer[];
  /** Voce fuori campo ed effetti sonori. */
  audios: AudioLayer[];
  /** Sticker e forme. */
  shapes: ShapeLayer[];
  version: number;
};

/** Elemento del reel: la clip con i dati del segmento. `id` è quello del segmento, `seconds` la sua durata nel reel. */
export type ReelItem = Clip & { seg: Segment; clipId: string; clipSeconds: number };

type Snapshot = {
  segments: Segment[];
  transitions: Record<string, Transition>;
  texts: TextLayer[];
  overlays: OverlayLayer[];
  audios: AudioLayer[];
  shapes: ShapeLayer[];
};

type ReelContext = ReelState & {
  /** "demo" con i dati di esempio, "live" con le clip dell'utente su Supabase. */
  mode: "demo" | "live";
  loading: boolean;
  projectName: string;
  /** Id del progetto salvato (solo in modalità live). */
  projectId: string | null;
  allClips: Clip[];
  selected: Clip[];
  reel: ReelItem[];
  uploading: number;
  /** Avanzamento del caricamento in corso: file corrente, fase e percentuale. */
  uploadProgress: UploadProgress | null;
  dismissError: () => void;
  error: string | null;
  toggleClip: (id: string) => void;
  setLength: (l: ReelLength) => void;
  /** Sceglie il preset di categoria e ne applica la durata. */
  setPreset: (id: PresetId) => void;
  /**
   * Genera lo showreel automatico: analizza i momenti migliori delle clip che non li hanno ancora, i battiti
   * della musica, poi monta. In modalità live si risolve quando la versione è salvata.
   */
  generate: (opts?: { seed?: number; pace?: Pace; ai?: boolean; captions?: CaptionLang | null }) => Promise<void>;
  /** Avanzamento della generazione in corso. */
  generating: { label: string; ratio: number } | null;
  removeFromReel: (id: string) => void;
  moveInReel: (id: string, dir: -1 | 1) => void;
  /** Sposta un segmento alla posizione `to` (indice finale). */
  moveSegment: (id: string, to: number) => void;
  /** Divide il segmento sotto l'istante `t` del reel; restituisce l'id del nuovo segmento. */
  splitAt: (t: number) => string | null;
  /** Nuovi punti di attacco/stacco nella clip sorgente, in secondi. */
  trimSegment: (id: string, edge: "in" | "out", value: number) => void;
  /** Modifica velocità, volume, colore, filtro o animazioni. `key` raggruppa le modifiche continue (cursori) in un solo passo di annulla. */
  updateSegment: (
    id: string,
    patch: Partial<Pick<Segment, "speed" | "volume" | "color" | "look" | "anim" | "fx">>,
    key?: string,
  ) => void;
  duplicateSegment: (id: string) => string | null;
  /** Inserisce una clip intera alla posizione `at` della timeline. */
  insertClip: (clipId: string, at: number) => string | null;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  setTransition: (id: string, t: Transition) => void;
  /** Aggiunge un testo all'istante `at` del reel; restituisce il suo id. */
  addText: (at: number, total: number) => string;
  updateText: (id: string, patch: Partial<Omit<TextLayer, "id">>, key?: string) => void;
  removeText: (id: string) => void;
  duplicateText: (id: string) => string | null;
  addOverlay: (clipId: string, at: number, total: number) => string | null;
  updateOverlay: (id: string, patch: Partial<Omit<OverlayLayer, "id" | "clipId">>, key?: string) => void;
  removeOverlay: (id: string) => void;
  duplicateOverlay: (id: string) => string | null;
  /** Carica (o, in demo, tiene in memoria) un file audio e lo mette sulla traccia all'istante `at`. */
  addAudio: (file: Blob, name: string, track: AudioTrack, at: number, total: number) => Promise<string | null>;
  updateAudio: (id: string, patch: Partial<Omit<AudioLayer, "id" | "path">>, key?: string) => void;
  removeAudio: (id: string) => void;
  duplicateAudio: (id: string) => string | null;
  addShape: (kind: ShapeKind, at: number, total: number, emoji?: string) => string;
  updateShape: (id: string, patch: Partial<Omit<ShapeLayer, "id">>, key?: string) => void;
  removeShape: (id: string) => void;
  duplicateShape: (id: string) => string | null;
  /** Titoli effettivi: quelli del progetto o, se vuoti, quelli ricavati dal profilo. */
  titles: Titles;
  setTitles: (patch: Partial<Titles>) => Promise<void>;
  music: { name: string; path: string; url?: string; volume: number } | null;
  uploadMusic: (file: File) => Promise<void>;
  removeMusic: () => Promise<void>;
  setMusicVolume: (v: number) => void;
  uploadFiles: (files: File[]) => Promise<void>;
  deleteClipForever: (id: string) => Promise<void>;
  /** Svuota il montaggio (le clip restano): si può annullare. */
  clearReel: () => void;
  /** Salva il montaggio attuale nella cronologia; `false` se il reel è vuoto. */
  saveToHistory: (kind: SavedKind, label?: string, format?: AspectId) => Promise<boolean>;
  listSaved: () => Promise<SavedReel[]>;
  /** Riapre uno showreel salvato al posto del montaggio attuale (si può annullare). */
  restoreSaved: (s: SavedReel) => Promise<void>;
  removeSaved: (s: SavedReel) => Promise<void>;
  /** Crea o modifica un lavoro: le clip indicate gli appartengono, le altre non più. */
  saveWork: (work: Work, clipIds: string[]) => Promise<void>;
  removeWork: (id: string) => Promise<void>;
};

/** Showreel salvato nella cronologia. */
export type SavedReel = {
  id: string;
  version: number;
  mark: SavedMark;
  duration: number;
  /** Numero di tratti del montaggio. */
  count: number;
  timeline: TimelineEntry[];
};

const HISTORY_KEY = "reelhub.history.demo";
const DEMO_EXTRA_KEY = "reelhub.clips.demo";

function savedFromRow(row: Pick<ReelVersionRow, "id" | "version" | "timeline" | "duration_seconds">): SavedReel | null {
  const mark = parseSavedMark(row.timeline?.[0]?.saved);
  if (!mark) return null;
  return {
    id: row.id,
    version: row.version,
    mark,
    duration: Number(row.duration_seconds) || 0,
    count: row.timeline.length,
    timeline: row.timeline,
  };
}

const readDemoHistory = (): ReelVersionRow[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const STORAGE_KEY = "reelhub.reel.v1";

const demoInitial: ReelState = {
  excluded: ["c7", "c8"],
  length: 60,
  preset: "auto",
  segments: ["c1", "c2", "c3", "c5", "c6", "c4"].map((id) =>
    wholeClip(id, demoClips.find((c) => c.id === id)?.seconds ?? 5),
  ),
  transitions: {},
  texts: [],
  overlays: [],
  audios: [],
  shapes: [],
  version: 3,
};

const Ctx = createContext<ReelContext | null>(null);

/** Sceglie le clip migliori finché la durata non supera quella richiesta. */
export function pickClips(pool: Clip[], length: number): string[] {
  const sorted = [...pool].sort((a, b) => b.score - a.score);
  const out: string[] = [];
  let total = 0;
  for (const c of sorted) {
    if (total >= length) break;
    out.push(c.id);
    total += c.seconds;
  }
  return out;
}

const statusTag: Record<ClipRow["status"], string> = {
  uploaded: "in attesa di analisi",
  analyzing: "analisi in corso",
  ready: "",
  failed: "analisi non riuscita",
};

const part = (v: unknown, fallback: number | null) => (typeof v === "number" ? v : (fallback ?? 0));

function toClip(row: ClipRow, urls: Record<string, string>): Clip {
  const palette = row.palette.length >= 2 ? row.palette : ["#3a3c42", "#5c6478"];
  const tags = [...visibleTags(row.tags), statusTag[row.status]].filter(Boolean).join(" · ");
  return {
    id: row.id,
    name: row.name,
    tags: tags || "Clip caricata",
    score: row.score ?? 0,
    breakdown: row.score_breakdown
      ? {
          quality: part(row.score_breakdown.quality, row.score),
          motion: part(row.score_breakdown.motion, row.score),
          variety: part(row.score_breakdown.variety, row.score),
        }
      : undefined,
    curve: parseCurve(row.score_breakdown),
    ai: parseAi(row.score_breakdown),
    seconds: Math.max(1, Math.round(Number(row.duration_seconds ?? 0))),
    duration: Number(row.duration_seconds) > 0 ? Number(row.duration_seconds) : 1,
    colors: [palette[0], palette[1]],
    thumbUrl: row.thumbnail_path ? urls[row.thumbnail_path] : undefined,
    storagePath: row.storage_path,
    work: workFromTags(row.tags),
    photo: row.tags.includes("Foto"),
  };
}

export function ReelProvider({ children }: { children: ReactNode }) {
  const mode = isSupabaseConfigured ? "live" : "demo";
  const [state, setState] = useState<ReelState>(
    mode === "demo"
      ? demoInitial
      : {
          excluded: [],
          length: 60,
          preset: "auto",
          segments: [],
          transitions: {},
          texts: [],
          overlays: [],
          audios: [],
          shapes: [],
          version: 0,
        },
  );
  const [rows, setRows] = useState<ClipRow[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [project, setProject] = useState<ProjectRow | null>(null);
  const [loading, setLoading] = useState(mode === "live");
  const [uploading, setUploading] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  /** Ultima versione del reel salvata (o in salvataggio). */
  const versionRef = useRef(mode === "demo" ? demoInitial.version : 0);
  const { me } = useMe();
  const [demoTitles, setDemoTitles] = useState<Partial<Titles>>({});
  const [musicUrl, setMusicUrl] = useState<string | undefined>();
  const [generating, setGenerating] = useState<{ label: string; ratio: number } | null>(null);

  // In modalità demo lo stato vive nel localStorage.
  useEffect(() => {
    if (mode === "demo" && loaded.current) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, mode]);

  // In demo, clip eliminate e lavori restano su questo dispositivo.
  const [demoExtra, setDemoExtra] = useState<{ removed: string[]; works: Record<string, Work> }>({
    removed: [],
    works: {},
  });
  useEffect(() => {
    if (mode !== "demo") return;
    try {
      const v = JSON.parse(localStorage.getItem(DEMO_EXTRA_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
      if (v && Array.isArray(v.removed)) setDemoExtra({ removed: v.removed, works: v.works ?? {} });
    } catch {
      /* dati non validi: si riparte da zero */
    }
  }, [mode]);
  const updateDemoExtra = useCallback(
    (
      f: (x: { removed: string[]; works: Record<string, Work> }) => { removed: string[]; works: Record<string, Work> },
    ) =>
      setDemoExtra((x) => {
        const next = f(x);
        localStorage.setItem(DEMO_EXTRA_KEY, JSON.stringify(next));
        return next;
      }),
    [],
  );

  const allClips = useMemo(
    () =>
      mode === "demo"
        ? demoClips
            .filter((c) => !demoExtra.removed.includes(c.id))
            .map((c) => ({ ...c, work: demoExtra.works[c.id] ?? null }))
        : rows.map((r) => toClip(r, urls)),
    [mode, rows, urls, demoExtra],
  );

  const report = useCallback((e: unknown) => setError(sentence(friendlyError(e))), []);

  // Gli avvisi di errore scompaiono da soli dopo qualche secondo.
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 8000);
    return () => window.clearTimeout(t);
  }, [error]);

  // Salvataggio delle modifiche al montaggio: raggruppate (700 ms) in una nuova versione del reel.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const saveTimer = useRef<number | null>(null);
  const pendingSave = useRef<Snapshot | null>(null);

  const flushSave = useCallback(async () => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const snap = pendingSave.current;
    if (!snap) return;
    pendingSave.current = null;
    versionRef.current += 1;
    const version = versionRef.current;
    setState((s) => ({ ...s, version }));
    if (mode !== "live" || !project) return;
    try {
      const saved = await saveReelVersion(
        project.id,
        version,
        toTimeline(snap.segments, snap.transitions, snap.texts, snap.overlays, snap.audios, snap.shapes),
      );
      if (saved.version > versionRef.current) {
        versionRef.current = saved.version;
        setState((s) => ({ ...s, version: saved.version }));
      }
    } catch (e) {
      report(e);
    }
  }, [mode, project, report]);

  // Chiudendo la pagina si salva subito quello che resta in sospeso.
  useEffect(() => {
    const onHide = () => void flushSave();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flushSave]);

  // Cronologia per Annulla/Ripeti. Le modifiche continue con la stessa `key` (un cursore trascinato) contano come una.
  const history = useRef<{ past: Snapshot[]; future: Snapshot[]; key?: string; at: number }>({
    past: [],
    future: [],
    at: 0,
  });
  const [historySize, setHistorySize] = useState({ past: 0, future: 0 });

  const apply = useCallback(
    (patch: Partial<Snapshot>, opts: { key?: string; immediate?: boolean; record?: boolean } = {}) => {
      const cur = stateRef.current;
      const next: Snapshot = {
        segments: cur.segments,
        transitions: cur.transitions,
        texts: cur.texts,
        overlays: cur.overlays,
        audios: cur.audios,
        shapes: cur.shapes,
        ...patch,
      };
      const h = history.current;
      if (opts.record !== false) {
        const now = Date.now();
        const coalesce = !!opts.key && h.key === opts.key && now - h.at < 1500;
        if (!coalesce)
          h.past.push({
            segments: cur.segments,
            transitions: cur.transitions,
            texts: cur.texts,
            overlays: cur.overlays,
            audios: cur.audios,
            shapes: cur.shapes,
          });
        if (h.past.length > 100) h.past.shift();
        h.future = [];
        h.key = opts.key;
        h.at = now;
        setHistorySize({ past: h.past.length, future: 0 });
      }
      stateRef.current = { ...cur, ...next };
      setState((s) => ({ ...s, ...next }));
      pendingSave.current = next;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (opts.immediate) return flushSave();
      saveTimer.current = window.setTimeout(() => void flushSave(), 700);
      return Promise.resolve();
    },
    [flushSave],
  );

  const travel = useCallback(
    (dir: "undo" | "redo") => {
      const h = history.current;
      const from = dir === "undo" ? h.past : h.future;
      const to = dir === "undo" ? h.future : h.past;
      const snap = from.pop();
      if (!snap) return;
      const cur = stateRef.current;
      to.push({
        segments: cur.segments,
        transitions: cur.transitions,
        texts: cur.texts,
        overlays: cur.overlays,
        audios: cur.audios,
        shapes: cur.shapes,
      });
      h.key = undefined;
      setHistorySize({ past: h.past.length, future: h.future.length });
      void apply(snap, { record: false });
    },
    [apply],
  );

  const urlsRef = useRef<Record<string, string>>({});
  useEffect(() => {
    urlsRef.current = urls;
  }, [urls]);

  /**
   * Legge dal database progetto, clip e ultima versione del reel e li mostra.
   * Il montaggio arrivato da un altro dispositivo sostituisce quello sullo schermo solo se è più recente
   * e qui non ci sono modifiche ancora da salvare.
   */
  const pullRef = useRef<(cancelled: () => boolean) => Promise<void>>(async () => {});
  const pull = async (cancelled: () => boolean) => {
    try {
      const p = await getOrCreateProject();
      const [list, reel] = await Promise.all([listClips(p.id), latestReelVersion(p.id)]);
      const known = urlsRef.current;
      const paths = list.map((c) => c.thumbnail_path).filter((x): x is string => !!x);
      const fresh = await signedUrls(paths.filter((x) => !known[x]));
      if (cancelled()) return;
      setProject(p);
      setRows(list);
      setUrls({ ...known, ...fresh });
      const base = {
        excluded: list.filter((c) => c.excluded).map((c) => c.id),
        length: p.target_seconds,
        preset: presetById(p.style).id,
      };
      const remote = reel?.version ?? 0;
      const editing = !!pendingSave.current || !!saveTimer.current;
      if (!loaded.current || (remote > versionRef.current && !editing)) {
        const durations = new Map(
          list.map((c) => [c.id, Number(c.duration_seconds) > 0 ? Number(c.duration_seconds) : 1]),
        );
        const { segments, transitions } = fromTimeline(reel?.timeline ?? [], (id) => durations.get(id));
        const texts = parseTextLayers(reel?.timeline?.[0]?.texts);
        const overlays = parseOverlays(reel?.timeline?.[0]?.overlays);
        const audios = parseAudioLayers(reel?.timeline?.[0]?.audios);
        const shapes = parseShapeLayers(reel?.timeline?.[0]?.shapes);
        versionRef.current = remote;
        stateRef.current = {
          ...stateRef.current,
          ...base,
          segments,
          transitions,
          texts,
          overlays,
          audios,
          shapes,
          version: remote,
        };
        setState((s) => ({ ...s, ...base, segments, transitions, texts, overlays, audios, shapes, version: remote }));
        // Annulla/Ripeti riguardano le modifiche fatte qui, non quelle arrivate da altri dispositivi.
        if (loaded.current) {
          history.current = { past: [], future: [], at: 0 };
          setHistorySize({ past: 0, future: 0 });
        }
      } else {
        setState((s) => ({ ...s, ...base }));
      }
      loaded.current = true;
    } catch (e) {
      if (!cancelled()) setError(sentence(friendlyError(e)));
    }
  };
  useEffect(() => {
    pullRef.current = pull;
  });

  // Caricamento iniziale.
  useEffect(() => {
    if (mode === "demo") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          // Il vecchio formato salvava solo l'ordine delle clip.
          if (Array.isArray(saved.order) && !saved.segments)
            saved.segments = (saved.order as string[]).map((id) =>
              wholeClip(id, demoClips.find((c) => c.id === id)?.seconds ?? 5),
            );
          delete saved.order;
          // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
          setState({
            ...demoInitial,
            ...saved,
            texts: parseTextLayers(saved.texts),
            overlays: parseOverlays(saved.overlays),
            shapes: parseShapeLayers(saved.shapes),
            // In demo l'audio vive solo in memoria: dopo un ricaricamento non c'è più.
            audios: [],
          });
          versionRef.current = saved.version ?? demoInitial.version;
        }
      } catch {
        /* stato salvato non valido: si riparte dai valori iniziali */
      }
      loaded.current = true;
      return;
    }
    let cancelled = false;
    void pullRef
      .current(() => cancelled)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Sincronizzazione tra dispositivi: le modifiche fatte altrove (computer, telefono) arrivano in tempo reale.
  const projectId = project?.id;
  useEffect(() => {
    const supabase = mode === "live" && projectId ? getBrowserSupabase() : null;
    if (!supabase || !projectId) return;
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void pullRef.current(() => false), 250);
    };
    const filter = `project_id=eq.${projectId}`;
    const ch = supabase
      .channel(`reel:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clips", filter }, soon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reel_versions", filter }, ({ new: row }) => {
        // Le versioni salvate da questo dispositivo sono già sullo schermo.
        if ((row as { version?: number }).version! > versionRef.current) soon();
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "projects", filter: `id=eq.${projectId}` },
        soon,
      )
      .subscribe((status) => {
        // Alla (ri)connessione si recupera quello che è cambiato nel frattempo.
        if (status === "SUBSCRIBED") soon();
      });
    // I telefoni sospendono la connessione quando l'app va in secondo piano: al ritorno si aggiorna.
    const onVisible = () => document.visibilityState === "visible" && soon();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", soon);
    window.addEventListener("focus", soon);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", soon);
      window.removeEventListener("focus", soon);
      void supabase.removeChannel(ch);
    };
  }, [mode, projectId]);

  // Spazio di archiviazione: si rilegge quando cambiano clip, musica o audio del montaggio.
  const ownerId = project?.owner_id;
  const storageKey = `${rows.length}|${project?.music_path ?? ""}|${state.audios.length}`;
  useEffect(() => {
    if (mode === "demo") {
      setStorageUsage({ bytes: 412 * 1024 ** 2, files: 17, demo: true });
      return;
    }
    if (ownerId) void refreshStorage(ownerId);
  }, [mode, ownerId, storageKey]);

  // URL firmato della traccia musicale.
  const musicPath = project?.music_path ?? null;
  useEffect(() => {
    if (!musicPath) return;
    let cancelled = false;
    void signedUrls([musicPath]).then((u) => !cancelled && setMusicUrl(u[musicPath]));
    return () => {
      cancelled = true;
    };
  }, [musicPath]);

  const titles = useMemo<Titles>(() => {
    const p = mode === "live" ? project : null;
    const defaults = {
      title: me?.name ?? "",
      subtitle: [me?.role, me?.city].filter(Boolean).join(" · "),
      contacts: me?.contacts ?? "",
    };
    if (mode === "demo")
      return {
        enabled: true,
        ...defaults,
        ...Object.fromEntries(Object.entries(demoTitles).filter(([, v]) => v !== "")),
      };
    return {
      enabled: p?.titles_enabled ?? true,
      title: p?.title_text || defaults.title,
      subtitle: p?.subtitle_text || defaults.subtitle,
      contacts: p?.contacts_text || defaults.contacts,
    };
  }, [mode, project, me, demoTitles]);

  const value = useMemo<ReelContext>(() => {
    const byId = new Map(allClips.map((c) => [c.id, c]));
    const selected = allClips.filter((c) => !state.excluded.includes(c.id));
    const durationOf = (clipId: string) => {
      const c = byId.get(clipId);
      return c ? (c.duration ?? c.seconds) : 0;
    };
    const reel: ReelItem[] = state.segments.flatMap((seg) => {
      const c = byId.get(seg.clipId);
      return c
        ? [{ ...c, id: seg.id, clipId: c.id, seg, seconds: segmentSeconds(seg), clipSeconds: c.duration ?? c.seconds }]
        : [];
    });
    const { segments, transitions } = state;
    const withSegments = (next: Segment[], opts?: { key?: string; immediate?: boolean }, t = transitions) =>
      apply({ segments: next, transitions: t }, opts);
    const patchSegment = (id: string, f: (s: Segment) => Segment, key?: string) =>
      void withSegments(
        segments.map((s) => (s.id === id ? f(s) : s)),
        { key },
      );
    const moveSegment = (id: string, to: number) => {
      const from = segments.findIndex((s) => s.id === id);
      if (from < 0) return;
      const target = Math.max(0, Math.min(segments.length - 1, to));
      if (target === from) return;
      const next = [...segments];
      const [seg] = next.splice(from, 1);
      next.splice(target, 0, seg);
      void withSegments(next);
    };

    const saveWork = async (work: Work, clipIds: string[]) => {
      if (mode !== "live") {
        updateDemoExtra((x) => {
          const works = Object.fromEntries(Object.entries(x.works).filter(([, w]) => w.id !== work.id));
          for (const id of clipIds) works[id] = work;
          return { ...x, works };
        });
        return;
      }
      try {
        const changed: ClipRow[] = [];
        for (const r of rows) {
          const cur = workFromTags(r.tags);
          const want = clipIds.includes(r.id) ? work : cur?.id === work.id ? null : cur;
          if (JSON.stringify(want) === JSON.stringify(cur)) continue;
          const tags = tagsWithWork(r.tags, want);
          await setClipTags(r.id, tags);
          changed.push({ ...r, tags });
        }
        const byRow = new Map(changed.map((r) => [r.id, r]));
        setRows((list) => list.map((r) => byRow.get(r.id) ?? r));
      } catch (e) {
        report(e);
      }
    };

    return {
      ...state,
      mode,
      loading,
      projectName: project?.name ?? "Showreel 2026",
      projectId: project?.id ?? null,
      allClips,
      selected,
      reel,
      uploading,
      uploadProgress,
      dismissError: () => setError(null),
      error,
      toggleClip: (id) => {
        const excluded = !state.excluded.includes(id);
        setState((s) => ({
          ...s,
          excluded: excluded ? [...s.excluded, id] : s.excluded.filter((x) => x !== id),
        }));
        if (mode === "live") setClipExcluded(id, excluded).catch(report);
      },
      setLength: (length) => {
        setState((s) => ({ ...s, length }));
        if (mode === "live" && project) updateProjectLength(project.id, length).catch(report);
      },
      setPreset: (id) => {
        const length = presetById(id).length;
        setState((s) => ({ ...s, preset: id, length }));
        if (mode === "live" && project) updateProjectPreset(project.id, id, length).catch(report);
      },
      generating,
      generate: async (opts = {}) => {
        const preset = presetById(state.preset);
        try {
          let pool = selected;
          // Clip caricate prima dell'analisi dei momenti: si analizzano ora, una volta sola.
          const missing =
            mode === "live"
              ? rows.filter((r) => selected.some((c) => c.id === r.id) && !parseCurve(r.score_breakdown))
              : [];
          if (missing.length) {
            setGenerating({ label: `Ricerca dei momenti migliori · 0 di ${missing.length}`, ratio: 0 });
            const signed = await signedUrls(missing.map((r) => r.storage_path));
            const updated = new Map<string, ClipRow>();
            for (const [k, r] of missing.entries()) {
              const label = `Ricerca dei momenti migliori · ${k + 1} di ${missing.length}`;
              try {
                const curve = await curveFromUrl(signed[r.storage_path], (p) =>
                  setGenerating({ label, ratio: (k + p) / missing.length }),
                );
                if (curve) updated.set(r.id, await saveClipCurve(r, curve));
              } catch {
                /* clip non leggibile: si usa la parte centrale */
              }
            }
            if (updated.size) {
              setRows((list) => list.map((r) => updated.get(r.id) ?? r));
              pool = selected.map((c) => {
                const row = updated.get(c.id);
                return row ? { ...c, curve: parseCurve(row.score_breakdown) } : c;
              });
            }
          }
          if (mode !== "live")
            pool = pool.map((c) => ({ ...c, curve: c.curve ?? demoCurve(c.id, c.duration ?? c.seconds) }));
          // Analisi avanzata (AI): impronta della scena di ogni clip, una volta sola, dalla sua miniatura.
          let bonus: Map<string, number> | undefined;
          if (opts.ai) {
            if (mode === "live") {
              const todo = rows.filter(
                (r) => pool.some((c) => c.id === r.id) && r.thumbnail_path && !parseAi(r.score_breakdown),
              );
              if (todo.length) {
                setGenerating({ label: `Download del modello AI (${AI_MODEL_MB} MB, solo la prima volta)`, ratio: 0 });
                await loadVision((p) =>
                  setGenerating({
                    label: `Download del modello AI (${AI_MODEL_MB} MB, solo la prima volta)`,
                    ratio: p,
                  }),
                );
                const signed = await signedUrls(todo.map((r) => r.thumbnail_path!));
                const updated = new Map<string, ClipRow>();
                for (const [k, r] of todo.entries()) {
                  setGenerating({
                    label: `Analisi AI delle scene · ${k + 1} di ${todo.length}`,
                    ratio: k / todo.length,
                  });
                  try {
                    const info = await analyzeImage(signed[r.thumbnail_path!]);
                    updated.set(r.id, await saveClipAnalysis(r, aiColumns(info)));
                  } catch {
                    /* miniatura non leggibile: la clip resta senza analisi AI */
                  }
                }
                if (updated.size) {
                  setRows((list) => list.map((r) => updated.get(r.id) ?? r));
                  pool = pool.map((c) => {
                    const row = updated.get(c.id);
                    return row ? { ...c, ai: parseAi(row.score_breakdown) } : c;
                  });
                }
              }
            } else pool = pool.map((c) => ({ ...c, ai: c.ai ?? demoAi(c.id, c.tags) }));
            bonus = await categoryBonus(pool, preset.id);
          }
          let beats = null;
          if (musicUrl) {
            setGenerating({ label: "Ricerca del ritmo della musica", ratio: 1 });
            beats = await musicBeats(musicUrl);
          }
          setGenerating({ label: "Montaggio", ratio: 1 });
          const built = autoReel(pool, preset, state.length, { beats, seed: opts.seed, pace: opts.pace, bonus });
          // Sottopancia: quelli della generazione precedente si sostituiscono, i testi scritti a mano restano.
          const kept = stateRef.current.texts.filter((l) => !isAutoText(l));
          const captions = opts.captions
            ? lowerThirds(built.segments, built.transitions, new Map(pool.map((c) => [c.id, c])), opts.captions)
            : [];
          await apply({ ...built, texts: [...kept, ...captions] }, { immediate: true });
        } finally {
          setGenerating(null);
        }
      },
      removeFromReel: (id) => {
        const t = { ...transitions };
        delete t[id];
        void withSegments(
          segments.filter((s) => s.id !== id),
          undefined,
          t,
        );
      },
      moveInReel: (id, dir) => moveSegment(id, segments.findIndex((s) => s.id === id) + dir),
      titles,
      setTitles: async (patch) => {
        if (mode !== "live" || !project) {
          setDemoTitles((t) => ({ ...t, ...patch }));
          return;
        }
        const map: Record<keyof Titles, string> = {
          enabled: "titles_enabled",
          title: "title_text",
          subtitle: "subtitle_text",
          contacts: "contacts_text",
        };
        const row = Object.fromEntries(Object.entries(patch).map(([k, v]) => [map[k as keyof Titles], v]));
        setProject({ ...project, ...row });
        try {
          setProject(await updateProject(project.id, row));
        } catch (e) {
          report(e);
        }
      },
      music: project?.music_path
        ? {
            name: project.music_name ?? "Traccia",
            path: project.music_path,
            url: musicUrl,
            volume: project.music_volume,
          }
        : null,
      uploadMusic: async (file) => {
        if (mode !== "live" || !project) return;
        setError(null);
        try {
          setProject(await uploadMusicFile(project, file));
        } catch (e) {
          report(e);
        }
      },
      removeMusic: async () => {
        if (!project) return;
        try {
          setProject(await removeMusicFile(project));
          setMusicUrl(undefined);
        } catch (e) {
          report(e);
        }
      },
      setMusicVolume: (v) => {
        if (!project) return;
        setProject({ ...project, music_volume: v });
        updateProject(project.id, { music_volume: v }).catch(report);
      },
      setTransition: (id, t) => {
        if ((transitions[id] ?? "taglio") === t) return;
        const next = { ...transitions };
        if (t === "taglio") delete next[id];
        else next[id] = t;
        void apply({ segments, transitions: next });
      },
      moveSegment,
      splitAt: (t) => {
        const times = reelTimes(
          reel.map((c) => c.seconds),
          reel.map((c) => transitions[c.id] ?? "taglio"),
        );
        let k = -1;
        reel.forEach((c, i) => {
          if (t >= times.starts[i] && t < times.starts[i] + c.seconds) k = i;
        });
        if (k < 0) return null;
        const seg = reel[k].seg;
        const src = seg.in + (t - times.starts[k]) * seg.speed;
        if (src - seg.in < MIN_SEGMENT || seg.out - src < MIN_SEGMENT) return null;
        const b: Segment = { ...seg, id: newSegmentId(seg.clipId), in: src };
        const next = segments.flatMap((s) => (s.id === seg.id ? [{ ...s, out: src }, b] : [s]));
        // La transizione in uscita passa alla seconda metà.
        const t2 = { ...transitions };
        if (t2[seg.id]) {
          t2[b.id] = t2[seg.id];
          delete t2[seg.id];
        }
        void withSegments(next, undefined, t2);
        return b.id;
      },
      trimSegment: (id, edge, value) =>
        patchSegment(
          id,
          (s) => {
            const max = durationOf(s.clipId);
            return edge === "in"
              ? { ...s, in: Math.max(0, Math.min(value, s.out - MIN_SEGMENT)) }
              : { ...s, out: Math.min(max, Math.max(value, s.in + MIN_SEGMENT)) };
          },
          `trim:${id}:${edge}`,
        ),
      updateSegment: (id, patch, key) => patchSegment(id, (s) => ({ ...s, ...patch }), key),
      duplicateSegment: (id) => {
        const i = segments.findIndex((s) => s.id === id);
        if (i < 0) return null;
        const copy = { ...segments[i], id: newSegmentId(segments[i].clipId) };
        void withSegments([...segments.slice(0, i + 1), copy, ...segments.slice(i + 1)]);
        return copy.id;
      },
      insertClip: (clipId, at) => {
        if (!byId.has(clipId)) return null;
        const base = wholeClip(clipId, durationOf(clipId), newSegmentId(clipId));
        // Una foto entra già con un movimento lento: si cambia dalla scheda Movimento.
        const seg = byId.get(clipId)?.photo ? { ...base, anim: { ...NO_ANIM, combo: "zoom-avanti" as const } } : base;
        const i = Math.max(0, Math.min(segments.length, at));
        void withSegments([...segments.slice(0, i), seg, ...segments.slice(i)]);
        return seg.id;
      },
      addText: (at, total) => {
        const layer = newTextLayer(at, total);
        void apply({ texts: [...state.texts, layer] });
        return layer.id;
      },
      updateText: (id, patch, key) =>
        void apply({ texts: state.texts.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, { key }),
      removeText: (id) => void apply({ texts: state.texts.filter((l) => l.id !== id) }),
      duplicateText: (id) => {
        const l = state.texts.find((x) => x.id === id);
        if (!l) return null;
        const copy = { ...l, id: newTextLayer(0, 1).id, start: l.start + l.dur };
        void apply({ texts: [...state.texts, copy] });
        return copy.id;
      },
      addOverlay: (clipId, at, total) => {
        const c = byId.get(clipId);
        if (!c) return null;
        const layer = newOverlay(clipId, at, total, c.duration ?? c.seconds);
        void apply({ overlays: [...state.overlays, layer] });
        return layer.id;
      },
      updateOverlay: (id, patch, key) =>
        void apply({ overlays: state.overlays.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, { key }),
      removeOverlay: (id) => void apply({ overlays: state.overlays.filter((l) => l.id !== id) }),
      duplicateOverlay: (id) => {
        const l = state.overlays.find((x) => x.id === id);
        if (!l) return null;
        const copy = { ...l, id: newOverlay(l.clipId, 0, 1, 1).id, start: l.start + l.dur };
        void apply({ overlays: [...state.overlays, copy] });
        return copy.id;
      },
      addAudio: async (file, name, track, at, total) => {
        try {
          const local = URL.createObjectURL(file);
          const length = await audioDuration(local);
          let path = local;
          if (mode === "live" && project) {
            path = await uploadProjectAudio(project, file, name);
            URL.revokeObjectURL(local);
          }
          const layer = newAudioLayer(path, name, track, at, total, length);
          void apply({ audios: [...stateRef.current.audios, layer] });
          return layer.id;
        } catch (e) {
          report(e);
          return null;
        }
      },
      updateAudio: (id, patch, key) =>
        void apply({ audios: state.audios.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, { key }),
      removeAudio: (id) => void apply({ audios: state.audios.filter((l) => l.id !== id) }),
      duplicateAudio: (id) => {
        const l = state.audios.find((x) => x.id === id);
        if (!l) return null;
        const copy = { ...l, id: newAudioLayer("", "", l.track, 0, 1, 1).id, start: l.start + l.dur };
        void apply({ audios: [...state.audios, copy] });
        return copy.id;
      },
      addShape: (kind, at, total, emoji) => {
        const layer = newShapeLayer(kind, at, total, emoji);
        void apply({ shapes: [...state.shapes, layer] });
        return layer.id;
      },
      updateShape: (id, patch, key) =>
        void apply({ shapes: state.shapes.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, { key }),
      removeShape: (id) => void apply({ shapes: state.shapes.filter((l) => l.id !== id) }),
      duplicateShape: (id) => {
        const l = state.shapes.find((x) => x.id === id);
        if (!l) return null;
        const copy = { ...l, id: newShapeLayer(l.kind, 0, 1).id, start: l.start + l.dur };
        void apply({ shapes: [...state.shapes, copy] });
        return copy.id;
      },
      undo: () => travel("undo"),
      redo: () => travel("redo"),
      canUndo: historySize.past > 0,
      canRedo: historySize.future > 0,
      uploadFiles: async (files) => {
        if (mode !== "live" || !project) return;
        setError(null);
        setUploading(files.length);
        let palettes = rows.map((r) => r.palette);
        for (const [index, file] of files.entries()) {
          const used = currentStorage();
          // Con Google Drive collegato i file non pesano sullo spazio di Supabase.
          if (
            used &&
            !(await uploadsGoToDrive()) &&
            used.bytes + Math.min(file.size, MAX_UPLOAD_BYTES) > STORAGE_QUOTA
          ) {
            setError(
              `${file.name}: spazio quasi esaurito (${formatBytes(used.bytes)} di ${formatBytes(STORAGE_QUOTA)}). Elimina qualche clip e riprova.`,
            );
            setUploading((n) => n - 1);
            continue;
          }
          let compressed = false;
          const progress = (step: UploadStep) => {
            if (step.stage === "compress" || step.stage === "photo") compressed = true;
            setUploadProgress({ index, count: files.length, name: file.name, compressed, step });
          };
          progress({
            stage: isPhoto(file) ? "photo" : file.size > MAX_UPLOAD_BYTES ? "compress" : "analyze",
            progress: 0,
          });
          try {
            const row = await uploadClip(project, file, palettes, progress);
            palettes = [...palettes, row.palette];
            const thumbs = row.thumbnail_path ? await signedUrls([row.thumbnail_path]) : {};
            setRows((r) => [...r, row]);
            setUrls((u) => ({ ...u, ...thumbs }));
          } catch (e) {
            setError(`${file.name}: ${friendlyError(e)}`);
          }
          setUploadProgress(null);
          setUploading((n) => n - 1);
        }
      },
      deleteClipForever: async (id) => {
        if (mode !== "live") {
          updateDemoExtra((x) => ({ ...x, removed: [...x.removed, id] }));
          setState((s) => ({
            ...s,
            segments: s.segments.filter((x) => x.clipId !== id),
            excluded: s.excluded.filter((x) => x !== id),
          }));
          return;
        }
        const row = rows.find((r) => r.id === id);
        if (!row) return;
        try {
          await deleteClip(row);
          setRows((r) => r.filter((x) => x.id !== id));
          setState((s) => ({
            ...s,
            segments: s.segments.filter((x) => x.clipId !== id),
            excluded: s.excluded.filter((x) => x !== id),
          }));
        } catch (e) {
          report(e);
        }
      },
      clearReel: () =>
        void apply(
          { segments: [], transitions: {}, texts: [], overlays: [], audios: [], shapes: [] },
          { immediate: true },
        ),
      saveToHistory: async (kind, label, format) => {
        const cur = stateRef.current;
        if (cur.segments.length === 0) return false;
        const fmt = format ?? readFormat(project?.id);
        const p = presetById(cur.preset);
        const mark: SavedMark = {
          label: (label ?? `Showreel ${p.label}`).slice(0, 80),
          at: new Date().toISOString(),
          format: fmt,
          kind,
        };
        const timeline = toTimeline(cur.segments, cur.transitions, cur.texts, cur.overlays, cur.audios, cur.shapes);
        timeline[0] = { ...timeline[0], saved: mark };
        try {
          if (mode !== "live" || !project) {
            const duration = timeline.reduce((t, e) => t + (e.out - e.in) / (e.speed ?? 1), 0);
            const row = {
              id: `demo-${Date.now()}`,
              version: Date.now(),
              timeline,
              duration_seconds: duration,
            } as ReelVersionRow;
            localStorage.setItem(HISTORY_KEY, JSON.stringify([row, ...readDemoHistory()].slice(0, 50)));
            return true;
          }
          await flushSave();
          // Il numero di versione si prende prima del salvataggio: l'evento in tempo reale non ricarica il reel.
          versionRef.current += 1;
          const saved = await saveReelVersion(project.id, versionRef.current, timeline);
          versionRef.current = Math.max(versionRef.current, saved.version);
          setState((s) => ({ ...s, version: versionRef.current }));
          return true;
        } catch (e) {
          report(e);
          return false;
        }
      },
      listSaved: async () => {
        const list = mode === "live" && project ? await listSavedVersions(project.id) : readDemoHistory();
        return list.map(savedFromRow).filter((x): x is SavedReel => !!x);
      },
      restoreSaved: async (saved) => {
        const { segments, transitions } = fromTimeline(saved.timeline, durationOf);
        const first = saved.timeline[0];
        await apply(
          {
            segments,
            transitions,
            texts: parseTextLayers(first?.texts),
            overlays: parseOverlays(first?.overlays),
            audios: mode === "live" ? parseAudioLayers(first?.audios) : [],
            shapes: parseShapeLayers(first?.shapes),
          },
          { immediate: true },
        );
      },
      removeSaved: async (saved) => {
        try {
          if (mode !== "live") {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(readDemoHistory().filter((r) => r.id !== saved.id)));
            return;
          }
          await unmarkSavedVersion({ id: saved.id, timeline: saved.timeline } as ReelVersionRow);
        } catch (e) {
          report(e);
        }
      },
      saveWork,
      removeWork: async (id) => {
        const w = allClips.find((c) => c.work?.id === id)?.work;
        if (w) await saveWork(w, []);
      },
    };
  }, [
    state,
    mode,
    loading,
    project,
    allClips,
    uploading,
    uploadProgress,
    error,
    rows,
    apply,
    travel,
    historySize,
    report,
    titles,
    musicUrl,
    generating,
    flushSave,
    updateDemoExtra,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useReel va usato dentro <ReelProvider>");
  return ctx;
}

export const formatTime = (s: number) => {
  const r = Math.round(s);
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
};

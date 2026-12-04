"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clips as demoClips, type Clip } from "./data";
import { isSupabaseConfigured } from "./supabase/env";
import {
  deleteClip,
  getOrCreateProject,
  latestReelVersion,
  listClips,
  removeMusic as removeMusicFile,
  updateProject,
  uploadMusic as uploadMusicFile,
  saveReelVersion,
  setClipExcluded,
  signedUrls,
  updateProjectLength,
  uploadClip,
  type UploadStep,
} from "./supabase/clips";
import type { ClipRow, ProjectRow } from "./supabase/types";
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
import { useMe } from "./me";
import { friendlyError, sentence } from "./errors";
import { MAX_UPLOAD_BYTES } from "./compress";

export type ReelLength = 30 | 60 | 90;

/** Caricamento in corso: indice del file (da 0), numero di file, nome e fase. */
export type UploadProgress = { index: number; count: number; name: string; compressed: boolean; step: UploadStep };

/** Percentuale complessiva (0-1) di un caricamento: fasi pesate per durata tipica, file dopo file. */
export function uploadPercent(u: UploadProgress) {
  const { stage, progress } = u.step;
  const [compress, analyze] = u.compressed ? [0.6, 0.1] : [0, 0.1];
  const file =
    stage === "compress"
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
  /** Segmenti del reel, nell'ordine della timeline. */
  segments: Segment[];
  /** Transizione in uscita di ogni segmento del reel (assente = taglio). */
  transitions: Record<string, Transition>;
  version: number;
};

/** Elemento del reel: la clip con i dati del segmento. `id` è quello del segmento, `seconds` la sua durata nel reel. */
export type ReelItem = Clip & { seg: Segment; clipId: string; clipSeconds: number };

type Snapshot = { segments: Segment[]; transitions: Record<string, Transition> };

type ReelContext = ReelState & {
  /** "demo" con i dati di esempio, "live" con le clip dell'utente su Supabase. */
  mode: "demo" | "live";
  loading: boolean;
  projectName: string;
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
  /** Genera una nuova versione; in modalità live si risolve quando è salvata. */
  generate: () => Promise<void>;
  removeFromReel: (id: string) => void;
  moveInReel: (id: string, dir: -1 | 1) => void;
  /** Sposta un segmento alla posizione `to` (indice finale). */
  moveSegment: (id: string, to: number) => void;
  /** Divide il segmento sotto l'istante `t` del reel; restituisce l'id del nuovo segmento. */
  splitAt: (t: number) => string | null;
  /** Nuovi punti di attacco/stacco nella clip sorgente, in secondi. */
  trimSegment: (id: string, edge: "in" | "out", value: number) => void;
  /** Modifica velocità, volume o colore. `key` raggruppa le modifiche continue (cursori) in un solo passo di annulla. */
  updateSegment: (id: string, patch: Partial<Pick<Segment, "speed" | "volume" | "color">>, key?: string) => void;
  duplicateSegment: (id: string) => string | null;
  /** Inserisce una clip intera alla posizione `at` della timeline. */
  insertClip: (clipId: string, at: number) => string | null;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  setTransition: (id: string, t: Transition) => void;
  /** Titoli effettivi: quelli del progetto o, se vuoti, quelli ricavati dal profilo. */
  titles: Titles;
  setTitles: (patch: Partial<Titles>) => Promise<void>;
  music: { name: string; path: string; url?: string; volume: number } | null;
  uploadMusic: (file: File) => Promise<void>;
  removeMusic: () => Promise<void>;
  setMusicVolume: (v: number) => void;
  uploadFiles: (files: File[]) => Promise<void>;
  deleteClipForever: (id: string) => Promise<void>;
};

const STORAGE_KEY = "reelhub.reel.v1";

const demoInitial: ReelState = {
  excluded: ["c7", "c8"],
  length: 60,
  segments: ["c1", "c2", "c3", "c5", "c6", "c4"].map((id) =>
    wholeClip(id, demoClips.find((c) => c.id === id)?.seconds ?? 5),
  ),
  transitions: {},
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

function toClip(row: ClipRow, urls: Record<string, string>): Clip {
  const palette = row.palette.length >= 2 ? row.palette : ["#3a3c42", "#5c6478"];
  const tags = [...row.tags, statusTag[row.status]].filter(Boolean).join(" · ");
  return {
    id: row.id,
    name: row.name,
    tags: tags || "Clip caricata",
    score: row.score ?? 0,
    seconds: Math.max(1, Math.round(Number(row.duration_seconds ?? 0))),
    duration: Number(row.duration_seconds) > 0 ? Number(row.duration_seconds) : 1,
    colors: [palette[0], palette[1]],
    thumbUrl: row.thumbnail_path ? urls[row.thumbnail_path] : undefined,
    storagePath: row.storage_path,
  };
}

export function ReelProvider({ children }: { children: ReactNode }) {
  const mode = isSupabaseConfigured ? "live" : "demo";
  const [state, setState] = useState<ReelState>(
    mode === "demo" ? demoInitial : { excluded: [], length: 60, segments: [], transitions: {}, version: 0 },
  );
  const [rows, setRows] = useState<ClipRow[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [project, setProject] = useState<ProjectRow | null>(null);
  const [loading, setLoading] = useState(mode === "live");
  const [uploading, setUploading] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  const { me } = useMe();
  const [demoTitles, setDemoTitles] = useState<Partial<Titles>>({});
  const [musicUrl, setMusicUrl] = useState<string | undefined>();

  // Caricamento iniziale.
  useEffect(() => {
    if (mode === "demo") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum da localStorage
        if (raw) {
          const saved = JSON.parse(raw);
          // Il vecchio formato salvava solo l'ordine delle clip.
          if (Array.isArray(saved.order) && !saved.segments)
            saved.segments = (saved.order as string[]).map((id) =>
              wholeClip(id, demoClips.find((c) => c.id === id)?.seconds ?? 5),
            );
          delete saved.order;
          setState({ ...demoInitial, ...saved });
          versionRef.current = saved.version ?? demoInitial.version;
        }
      } catch {
        /* stato salvato non valido: si riparte dai valori iniziali */
      }
      loaded.current = true;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const p = await getOrCreateProject();
        const [list, reel] = await Promise.all([listClips(p.id), latestReelVersion(p.id)]);
        const thumbs = await signedUrls(list.map((c) => c.thumbnail_path).filter((x): x is string => !!x));
        if (cancelled) return;
        setProject(p);
        setRows(list);
        setUrls(thumbs);
        const durations = new Map(list.map((c) => [c.id, Number(c.duration_seconds) > 0 ? Number(c.duration_seconds) : 1]));
        const { segments, transitions } = fromTimeline(reel?.timeline ?? [], (id) => durations.get(id));
        versionRef.current = reel?.version ?? 0;
        setState({
          excluded: list.filter((c) => c.excluded).map((c) => c.id),
          length: p.target_seconds,
          segments,
          transitions,
          version: reel?.version ?? 0,
        });
      } catch (e) {
        if (!cancelled) setError(sentence(friendlyError(e)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // In modalità demo lo stato vive nel localStorage.
  useEffect(() => {
    if (mode === "demo" && loaded.current) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, mode]);

  const allClips = useMemo(() => (mode === "demo" ? demoClips : rows.map((r) => toClip(r, urls))), [mode, rows, urls]);

  const report = useCallback((e: unknown) => setError(sentence(friendlyError(e))), []);

  // Gli avvisi di errore scompaiono da soli dopo qualche secondo.
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 8000);
    return () => window.clearTimeout(t);
  }, [error]);

  const saveOrder = useCallback(
    async (order: string[], transitions: Record<string, Transition>, version: number) => {
      if (mode !== "live" || !project) return;
      const byId = new Map(allClips.map((c) => [c.id, c]));
      const timeline: TimelineEntry[] = order.map((id) => ({
        clip_id: id,
        in: 0,
        out: byId.get(id)?.seconds ?? 0,
        transition: transitions[id] ?? "taglio",
      }));
      try {
        await saveReelVersion(project.id, version, timeline);
      } catch (e) {
        report(e);
      }
    },
    [mode, project, allClips, report],
  );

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
    const reel = state.order.map((id) => byId.get(id)).filter((c): c is Clip => !!c);

    const editOrder = (order: string[], transitions = state.transitions) => {
      const version = state.version + 1;
      setState((s) => ({ ...s, order, transitions, version }));
      return saveOrder(order, transitions, version);
    };

    return {
      ...state,
      mode,
      loading,
      projectName: project?.name ?? "Showreel 2026",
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
      generate: () => editOrder(pickClips(selected, state.length)),
      removeFromReel: (id) => void editOrder(state.order.filter((x) => x !== id)),
      moveInReel: (id, dir) => {
        const i = state.order.indexOf(id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= state.order.length) return;
        const order = [...state.order];
        [order[i], order[j]] = [order[j], order[i]];
        void editOrder(order);
      },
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
        if ((state.transitions[id] ?? "taglio") === t) return;
        const transitions = { ...state.transitions };
        if (t === "taglio") delete transitions[id];
        else transitions[id] = t;
        void editOrder(state.order, transitions);
      },
      uploadFiles: async (files) => {
        if (mode !== "live" || !project) return;
        setError(null);
        setUploading(files.length);
        let palettes = rows.map((r) => r.palette);
        for (const [index, file] of files.entries()) {
          let compressed = false;
          const progress = (step: UploadStep) => {
            if (step.stage === "compress") compressed = true;
            setUploadProgress({ index, count: files.length, name: file.name, compressed, step });
          };
          progress({ stage: file.size > MAX_UPLOAD_BYTES ? "compress" : "analyze", progress: 0 });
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
        const row = rows.find((r) => r.id === id);
        if (!row) return;
        try {
          await deleteClip(row);
          setRows((r) => r.filter((x) => x.id !== id));
          setState((s) => ({
            ...s,
            order: s.order.filter((x) => x !== id),
            excluded: s.excluded.filter((x) => x !== id),
          }));
        } catch (e) {
          report(e);
        }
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
    saveOrder,
    report,
    titles,
    musicUrl,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useReel va usato dentro <ReelProvider>");
  return ctx;
}

export const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

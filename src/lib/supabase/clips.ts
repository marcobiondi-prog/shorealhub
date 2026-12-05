"use client";

import { analyzeVideo, totalScore, varietyScore } from "@/lib/analysis";
import type { Curve } from "@/lib/moments";
import { compressVideo, MAX_UPLOAD_BYTES } from "@/lib/compress";
import { isPhoto, photoToVideo } from "@/lib/photo-video";
import { uploadWithProgress } from "./upload";
import { getBrowserSupabase } from "./client";
import { CLIPS_BUCKET } from "./env";
import { deleteFromDrive, driveObjectUrl, isDrivePath, uploadsGoToDrive, uploadToDrive } from "@/lib/google/drive";

/** Rimuove file dal bucket o da Google Drive, secondo il percorso. Gli errori del Drive non bloccano. */
async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  const bucket = list.filter((p) => !isDrivePath(p));
  if (bucket.length) await db().storage.from(CLIPS_BUCKET).remove(bucket);
  await Promise.all(list.filter(isDrivePath).map((p) => deleteFromDrive(p).catch(() => {})));
}

/**
 * Salva un file dell'utente: su Google Drive se collegato (e scelto), altrimenti nel bucket.
 * Restituisce il percorso da salvare nel database.
 */
async function putFile(
  bucketPath: string,
  file: Blob,
  name: string,
  onProgress?: (sent: number, total: number) => void,
): Promise<string> {
  if (await uploadsGoToDrive()) return uploadToDrive(file, name, onProgress);
  await uploadWithProgress(CLIPS_BUCKET, bucketPath, file, (sent, total) => onProgress?.(sent, total));
  return bucketPath;
}
import type { ClipRow, ProjectRow, ReelVersionRow, TimelineEntry } from "./types";

function db() {
  const supabase = getBrowserSupabase();
  if (!supabase) throw new Error("Supabase non configurato");
  return supabase;
}

/** Restituisce il progetto più recente dell'utente, creandone uno se non ne ha. */
export async function getOrCreateProject(name = "Showreel"): Promise<ProjectRow> {
  const supabase = db();
  const { data: existing, error } = await supabase
    .from("projects")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (existing) return existing;
  const { data, error: insertError } = await supabase.from("projects").insert({ name }).select().single();
  if (insertError) throw insertError;
  return data;
}

export async function listClips(projectId: string): Promise<ClipRow[]> {
  const { data, error } = await db()
    .from("clips")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/**
 * Analizza il file nel browser, carica video e miniatura nel bucket e registra la clip
 * con punteggio e tag. `others` sono le palette delle clip già presenti, per la varietà.
 */
/** Fase del caricamento di una clip, con avanzamento da 0 a 1 e, per l'invio, i byte. */
export type UploadStep =
  | { stage: "compress"; progress: number }
  | { stage: "photo"; progress: number }
  | { stage: "analyze"; progress: number }
  | { stage: "upload"; progress: number; sent: number; total: number };

export async function uploadClip(
  project: ProjectRow,
  original: File,
  others: string[][],
  onStep?: (step: UploadStep) => void,
): Promise<ClipRow> {
  const supabase = db();
  // Lo spazio gratuito accetta file fino a 50 MB: i video più grandi si comprimono prima nel browser.
  // Le foto diventano una breve clip con movimento lento; i video più grandi del limite si comprimono.
  const photo = isPhoto(original);
  const file = photo
    ? await photoToVideo(original, (progress) => onStep?.({ stage: "photo", progress }))
    : original.size > MAX_UPLOAD_BYTES
      ? await compressVideo(original, (progress) => onStep?.({ stage: "compress", progress }))
      : original;
  onStep?.({ stage: "analyze", progress: 0 });
  const analysis = await analyzeVideo(file, (progress) => onStep?.({ stage: "analyze", progress }));

  const safeName = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_");
  const base = `${project.owner_id}/${project.id}/${crypto.randomUUID()}`;
  const bucketPath = `${base}-${safeName}`;
  const thumbPath = analysis.thumbnail ? `${base}.jpg` : null;

  onStep?.({ stage: "upload", progress: 0, sent: 0, total: file.size });
  const path = await putFile(bucketPath, file, file.name, (sent, total) =>
    onStep?.({ stage: "upload", progress: total ? sent / total : 0, sent, total }),
  );

  if (thumbPath && analysis.thumbnail) {
    const { error } = await supabase.storage
      .from(CLIPS_BUCKET)
      .upload(thumbPath, analysis.thumbnail, { contentType: "image/jpeg", upsert: false });
    if (error) console.warn("Miniatura non caricata:", error.message);
  }

  const breakdown = { ...analysis.breakdown, variety: varietyScore(analysis.palette, others) };
  const curve = analysis.curve ? curveColumns(analysis.curve) : {};
  const { data, error } = await supabase
    .from("clips")
    .insert({
      project_id: project.id,
      name: original.name.replace(/\.[^.]+$/, ""),
      storage_path: path,
      thumbnail_path: thumbPath,
      duration_seconds: analysis.duration,
      status: "ready",
      score: totalScore(breakdown),
      score_breakdown: { ...breakdown, ...curve },
      tags: photo ? ["Foto", ...analysis.tags.filter((t) => !/^(movimento|statico)$/.test(t))] : analysis.tags,
      palette: analysis.palette,
    })
    .select()
    .single();
  if (error) {
    // Senza la riga nel database i file resterebbero orfani.
    await removeFiles([path, thumbPath]);
    throw error;
  }
  return data;
}

/** Campi della curva dei momenti dentro score_breakdown (niente colonne nuove nel database). */
export const curveColumns = (c: Curve) => ({ curve_step: c.step, curve: c.v, curve_motion: c.m });

/** Aggiunge dati di analisi a score_breakdown (niente colonne nuove nel database). */
export async function saveClipAnalysis(row: ClipRow, patch: Record<string, number | number[]>): Promise<ClipRow> {
  const score_breakdown = { ...(row.score_breakdown ?? {}), ...patch };
  const { data, error } = await db().from("clips").update({ score_breakdown }).eq("id", row.id).select().single();
  if (error) throw error;
  return data;
}

/** Salva la curva dei momenti di una clip analizzata dopo il caricamento. */
export async function saveClipCurve(row: ClipRow, curve: Curve): Promise<ClipRow> {
  const score_breakdown = { ...(row.score_breakdown ?? {}), ...curveColumns(curve) };
  const { data, error } = await db().from("clips").update({ score_breakdown }).eq("id", row.id).select().single();
  if (error) throw error;
  return data;
}

export async function setClipTags(id: string, tags: string[]) {
  const { error } = await db().from("clips").update({ tags }).eq("id", id);
  if (error) throw error;
}

/** Showreel salvati nella cronologia: le versioni con il segno `saved`, dalla più recente. */
export async function listSavedVersions(projectId: string): Promise<ReelVersionRow[]> {
  const q = db().from("reel_versions").select("*").eq("project_id", projectId).order("version", { ascending: false });
  const { data, error } = await q.not("timeline->0->saved", "is", null).limit(100);
  if (!error) return data ?? [];
  // Filtro sul JSON non disponibile: si leggono le versioni recenti e si filtra qui.
  const { data: all, error: e2 } = await db()
    .from("reel_versions")
    .select("*")
    .eq("project_id", projectId)
    .order("version", { ascending: false })
    .limit(300);
  if (e2) throw e2;
  return (all ?? []).filter((r) => r.timeline?.[0]?.saved);
}

/** Toglie il segno di cronologia da una versione (il montaggio resta tra le versioni). */
export async function unmarkSavedVersion(row: ReelVersionRow) {
  const timeline = row.timeline.map((e, i) => {
    if (i !== 0) return e;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- si scarta il segno
    const { saved, ...rest } = e;
    return rest;
  });
  const { error } = await db().from("reel_versions").update({ timeline }).eq("id", row.id);
  if (error) throw error;
}

export async function setClipExcluded(id: string, excluded: boolean) {
  const { error } = await db().from("clips").update({ excluded }).eq("id", id);
  if (error) throw error;
}

export async function deleteClip(clip: Pick<ClipRow, "id" | "storage_path" | "thumbnail_path">) {
  const supabase = db();
  const { error } = await supabase.from("clips").delete().eq("id", clip.id);
  if (error) throw error;
  await removeFiles([clip.storage_path, clip.thumbnail_path]);
}

/** URL temporanei (1 ora) per file privati del bucket, nello stesso ordine dei percorsi. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const out: Record<string, string> = {};
  const bucket = paths.filter((p) => !isDrivePath(p));
  const drive = paths.filter(isDrivePath);
  if (bucket.length) {
    const { data } = await db().storage.from(CLIPS_BUCKET).createSignedUrls(bucket, 3600);
    data?.forEach((d) => {
      if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
    });
  }
  // File su Google Drive: URL locali dalla cache del browser (scaricati una volta).
  await Promise.all(
    drive.map(async (p) => {
      try {
        out[p] = await driveObjectUrl(p);
      } catch {
        /* file non raggiungibile: la clip resta senza anteprima */
      }
    }),
  );
  return out;
}

export async function latestReelVersion(projectId: string): Promise<ReelVersionRow | null> {
  const { data, error } = await db()
    .from("reel_versions")
    .select("*")
    .eq("project_id", projectId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveReelVersion(
  projectId: string,
  version: number,
  timeline: TimelineEntry[],
): Promise<ReelVersionRow> {
  const duration = timeline.reduce((t, e) => t + (e.out - e.in) / (e.speed ?? 1), 0);
  const insert = (v: number) =>
    db()
      .from("reel_versions")
      .insert({ project_id: projectId, version: v, timeline, duration_seconds: duration })
      .select()
      .single();
  let { data, error } = await insert(version);
  // Un altro dispositivo ha già salvato questo numero di versione: si salva come versione successiva
  // (vince la modifica più recente).
  for (let attempt = 0; error?.code === "23505" && attempt < 3; attempt++) {
    const latest = await latestReelVersion(projectId);
    ({ data, error } = await insert((latest?.version ?? version) + 1));
  }
  if (error) throw error;
  return data!;
}

export async function updateProjectLength(projectId: string, target_seconds: 30 | 60 | 90) {
  const { error } = await db().from("projects").update({ target_seconds }).eq("id", projectId);
  if (error) throw error;
}

/** Preset di categoria scelto nel Generatore (colonna style), con la sua durata. */
export async function updateProjectPreset(projectId: string, style: string, target_seconds: 30 | 60 | 90) {
  const { error } = await db().from("projects").update({ style, target_seconds }).eq("id", projectId);
  if (error) throw error;
}

export type ProjectPatch = Partial<
  Pick<
    ProjectRow,
    "titles_enabled" | "title_text" | "subtitle_text" | "contacts_text" | "music_path" | "music_name" | "music_volume"
  >
>;

export async function updateProject(projectId: string, patch: ProjectPatch): Promise<ProjectRow> {
  const { data, error } = await db().from("projects").update(patch).eq("id", projectId).select().single();
  if (error) throw error;
  return data;
}

/** Carica un file audio del montaggio (voce fuori campo, effetto sonoro); restituisce il percorso. */
export async function uploadProjectAudio(project: ProjectRow, file: Blob, name: string): Promise<string> {
  const type = file.type.split(";")[0];
  if (!type.startsWith("audio/")) throw new Error("Scegli un file audio (MP3, M4A, WAV…)");
  const safeName = name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 60);
  return putFile(`${project.owner_id}/${project.id}/audio-${crypto.randomUUID()}-${safeName}`, file, safeName);
}

/** Carica la traccia musicale del progetto, sostituendo quella precedente. */
export async function uploadMusic(project: ProjectRow, file: File): Promise<ProjectRow> {
  if (!file.type.startsWith("audio/")) throw new Error("Scegli un file audio (MP3, M4A, WAV…)");
  const safeName = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_");
  const path = await putFile(
    `${project.owner_id}/${project.id}/musica-${crypto.randomUUID()}-${safeName}`,
    file,
    safeName,
  );
  const updated = await updateProject(project.id, { music_path: path, music_name: file.name.replace(/\.[^.]+$/, "") });
  await removeFiles([project.music_path]);
  return updated;
}

export async function removeMusic(project: ProjectRow): Promise<ProjectRow> {
  const updated = await updateProject(project.id, { music_path: null, music_name: null });
  await removeFiles([project.music_path]);
  return updated;
}

export type MoveProgress = { done: number; total: number; name: string };

/** File dell'utente ancora nel bucket di Supabase (clip e musica dei progetti), da spostare su Drive. */
export async function filesToMove(ownerId: string) {
  const supabase = db();
  const [clips, projects] = await Promise.all([
    supabase
      .from("clips")
      .select("id, storage_path, name")
      .eq("owner_id", ownerId)
      .not("storage_path", "like", "gdrive:%"),
    supabase
      .from("projects")
      .select("id, music_path, music_name")
      .eq("owner_id", ownerId)
      .not("music_path", "is", null)
      .not("music_path", "like", "gdrive:%"),
  ]);
  if (clips.error) throw clips.error;
  if (projects.error) throw projects.error;
  return {
    clips: (clips.data ?? []) as { id: string; storage_path: string; name: string }[],
    projects: (projects.data ?? []) as { id: string; music_path: string; music_name: string | null }[],
  };
}

/**
 * Sposta su Google Drive i file ancora su Supabase: scarica, carica su Drive, aggiorna il percorso nel database
 * e solo allora elimina la copia su Supabase. Se un file non riesce, resta dov'era.
 */
export async function moveFilesToDrive(ownerId: string, onProgress?: (p: MoveProgress) => void) {
  const { clips, projects } = await filesToMove(ownerId);
  const jobs = [
    ...clips.map((c) => ({
      table: "clips" as const,
      id: c.id,
      column: "storage_path",
      path: c.storage_path,
      name: c.name || "clip",
    })),
    ...projects.map((p) => ({
      table: "projects" as const,
      id: p.id,
      column: "music_path",
      path: p.music_path,
      name: p.music_name ?? "musica",
    })),
  ];
  const supabase = db();
  let done = 0;
  let failed = 0;
  for (const job of jobs) {
    onProgress?.({ done, total: jobs.length, name: job.name });
    try {
      const { data, error } = await supabase.storage.from(CLIPS_BUCKET).download(job.path);
      if (error || !data) throw error ?? new Error("download");
      const fileName = job.path.split("/").pop() ?? job.name;
      const drivePath = await uploadToDrive(data, fileName);
      const { error: upd } =
        job.table === "clips"
          ? await supabase.from("clips").update({ storage_path: drivePath }).eq("id", job.id)
          : await supabase.from("projects").update({ music_path: drivePath }).eq("id", job.id);
      if (upd) {
        await deleteFromDrive(drivePath).catch(() => {});
        throw upd;
      }
      await supabase.storage.from(CLIPS_BUCKET).remove([job.path]);
    } catch {
      failed++;
    }
    done++;
  }
  onProgress?.({ done, total: jobs.length, name: "" });
  return { moved: done - failed, failed, total: jobs.length };
}

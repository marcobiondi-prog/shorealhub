"use client";

import { getBrowserSupabase } from "./client";
import { CLIPS_BUCKET } from "./env";
import type { ClipRow, ProjectRow } from "./types";

/** Legge la durata di un file video nel browser, senza caricarlo. */
export function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? Math.round(video.duration * 100) / 100 : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

/** Restituisce il progetto più recente dell'utente, creandone uno se non ne ha. */
export async function getOrCreateProject(name = "Showreel"): Promise<ProjectRow> {
  const supabase = getBrowserSupabase();
  if (!supabase) throw new Error("Supabase non configurato");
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

/** Carica un file nel bucket e registra la clip nel progetto. */
export async function uploadClip(project: ProjectRow, file: File): Promise<ClipRow> {
  const supabase = getBrowserSupabase();
  if (!supabase) throw new Error("Supabase non configurato");

  const safeName = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_");
  const path = `${project.owner_id}/${project.id}/${crypto.randomUUID()}-${safeName}`;
  const duration = await readVideoDuration(file);

  const { error: uploadError } = await supabase.storage
    .from(CLIPS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;

  const { data, error } = await supabase
    .from("clips")
    .insert({
      project_id: project.id,
      name: file.name.replace(/\.[^.]+$/, ""),
      storage_path: path,
      duration_seconds: duration,
    })
    .select()
    .single();
  if (error) {
    // Senza la riga nel database il file resterebbe orfano.
    await supabase.storage.from(CLIPS_BUCKET).remove([path]);
    throw error;
  }
  return data;
}

export async function listClips(projectId: string): Promise<ClipRow[]> {
  const supabase = getBrowserSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("clips")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** URL temporaneo (1 ora) per riprodurre una clip privata. */
export async function clipUrl(path: string): Promise<string | null> {
  const supabase = getBrowserSupabase();
  if (!supabase) return null;
  const { data } = await supabase.storage.from(CLIPS_BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

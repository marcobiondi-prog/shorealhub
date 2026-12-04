"use client";

import { db, SHOWCASE_BUCKET } from "./supabase/community";
import type { ShowcaseCategory, ShowcaseRow } from "./supabase/types";

/** Limite del piano gratuito di Supabase per un singolo file. */
export const MAX_SHOWCASE_BYTES = 50 * 1024 * 1024;

/** Fotogramma JPEG del video a circa 1 secondo, per l'anteprima in classifica. */
async function posterOf(blob: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(blob);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await new Promise<void>((res, rej) => {
      video.onloadeddata = () => res();
      video.onerror = () => rej(new Error("video"));
    });
    await new Promise<void>((res) => {
      video.onseeked = () => res();
      video.currentTime = Math.min(1, video.duration / 2 || 0);
    });
    const w = 640;
    const h = Math.round((w * video.videoHeight) / Math.max(1, video.videoWidth));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(video, 0, 0, w, h);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Carica il file esportato nel bucket pubblico e lo registra in classifica. */
export async function publishReel(opts: {
  ownerId: string;
  blob: Blob;
  extension: string;
  title: string;
  category: ShowcaseCategory;
  duration: number;
  width: number;
  height: number;
}): Promise<ShowcaseRow> {
  if (opts.blob.size > MAX_SHOWCASE_BYTES)
    throw new Error("Il file supera i 50 MB: esportalo in 720p o accorcia il reel.");
  const supabase = db();
  const base = `${opts.ownerId}/${crypto.randomUUID()}`;
  const videoPath = `${base}.${opts.extension.replace(/^\./, "")}`;
  const poster = await posterOf(opts.blob);
  const thumbPath = poster ? `${base}.jpg` : null;

  const bucket = supabase.storage.from(SHOWCASE_BUCKET);
  const { error: up } = await bucket.upload(videoPath, opts.blob, { contentType: opts.blob.type, upsert: false });
  if (up) throw up;
  if (poster && thumbPath) await bucket.upload(thumbPath, poster, { contentType: "image/jpeg", upsert: false });

  const { data, error } = await supabase
    .from("showcase")
    .insert({
      title: opts.title,
      category: opts.category,
      video_path: videoPath,
      thumbnail_path: thumbPath,
      duration_seconds: Math.round(opts.duration * 100) / 100,
      width: opts.width,
      height: opts.height,
    })
    .select()
    .single();
  if (error) {
    await bucket.remove([videoPath, ...(thumbPath ? [thumbPath] : [])]);
    throw error;
  }
  return data;
}

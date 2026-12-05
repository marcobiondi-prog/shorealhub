"use client";

import { useSyncExternalStore } from "react";
import { getBrowserSupabase } from "./supabase/client";
import { CLIPS_BUCKET } from "./supabase/env";
import { SHOWCASE_BUCKET } from "./supabase/community";

/** Spazio dei file nel piano gratuito di Supabase (per tutto il progetto). */
export const STORAGE_QUOTA = 1024 ** 3;

export type StorageUsage = { bytes: number; files: number; demo?: boolean };

let usage: StorageUsage | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Spazio usato noto in questo momento (null se non ancora letto). */
export const currentStorage = () => usage;

export function setStorageUsage(u: StorageUsage | null) {
  usage = u;
  emit();
}

/** Somma i file di una cartella e delle sue sottocartelle (al massimo `depth` livelli). */
async function folderSize(bucket: string, prefix: string, depth: number): Promise<StorageUsage> {
  const supabase = getBrowserSupabase();
  if (!supabase) return { bytes: 0, files: 0 };
  const total = { bytes: 0, files: 0 };
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error || !data) break;
    for (const item of data) {
      if (item.id === null) {
        // Cartella: si scende di un livello.
        if (depth > 0) {
          const sub = await folderSize(bucket, `${prefix}/${item.name}`, depth - 1);
          total.bytes += sub.bytes;
          total.files += sub.files;
        }
      } else {
        total.bytes += Number((item.metadata as { size?: number } | null)?.size ?? 0);
        total.files += 1;
      }
    }
    if (data.length < 1000) break;
  }
  return total;
}

let pending: Promise<void> | null = null;

/** Rilegge lo spazio usato dai file dell'utente: clip, musica, audio e reel pubblicati. */
export function refreshStorage(ownerId: string) {
  if (pending) return pending;
  pending = (async () => {
    try {
      const parts = await Promise.all([folderSize(CLIPS_BUCKET, ownerId, 2), folderSize(SHOWCASE_BUCKET, ownerId, 2)]);
      setStorageUsage({
        bytes: parts.reduce((t, p) => t + p.bytes, 0),
        files: parts.reduce((t, p) => t + p.files, 0),
      });
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export function useStorageUsage() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => usage,
    () => null,
  );
}

export function formatBytes(n: number) {
  if (n >= 1024 ** 4) return `${(n / 1024 ** 4).toLocaleString("it-IT", { maximumFractionDigits: 2 })} TB`;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toLocaleString("it-IT", { maximumFractionDigits: 2 })} GB`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2).toLocaleString("it-IT")} MB`;
  return `${Math.max(0, Math.round(n / 1024)).toLocaleString("it-IT")} KB`;
}

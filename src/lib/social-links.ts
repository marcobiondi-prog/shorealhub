"use client";

import { useSyncExternalStore } from "react";

/**
 * Lavori pubblicati sui social (YouTube, Instagram, TikTok, Vimeo) aggiunti come riferimento:
 * anteprima e link, non clip da montare. Restano su questo dispositivo, per ogni account.
 */

export type Platform = "youtube" | "instagram" | "tiktok" | "vimeo" | "altro";

export type SocialWork = {
  id: string;
  url: string;
  platform: Platform;
  title: string | null;
  author: string | null;
  thumb: string | null;
  addedAt: number;
};

export const PLATFORM_LABEL: Record<Platform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  vimeo: "Vimeo",
  altro: "Link",
};

/** Riconosce la piattaforma; per YouTube ricava anche l'id del video (anteprima senza chiavi). */
export function parseSocialLink(raw: string): { url: string; platform: Platform; youtubeId: string | null } | null {
  let u: URL;
  try {
    u = new URL(raw.trim().match(/^https?:\/\//i) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let youtubeId: string | null = null;
  let platform: Platform = "altro";
  if (host === "youtu.be") {
    platform = "youtube";
    youtubeId = u.pathname.slice(1).split("/")[0] || null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    platform = "youtube";
    youtubeId = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ?? null;
  } else if (host === "instagram.com" || host === "instagr.am") platform = "instagram";
  else if (host === "tiktok.com" || host.endsWith(".tiktok.com")) platform = "tiktok";
  else if (host === "vimeo.com" || host === "player.vimeo.com") platform = "vimeo";
  if (youtubeId && !/^[\w-]{6,20}$/.test(youtubeId)) youtubeId = null;
  return { url: u.toString(), platform, youtubeId };
}

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; list: SocialWork[] }>();
const EMPTY: SocialWork[] = [];
const keyOf = (owner: string) => `reelhub.social.${owner}`;

function read(owner: string): SocialWork[] {
  const raw = localStorage.getItem(keyOf(owner));
  const hit = cache.get(owner);
  if (hit && hit.raw === raw) return hit.list;
  let list: SocialWork[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed as SocialWork[];
  } catch {
    // Dati rovinati: si riparte da zero.
  }
  cache.set(owner, { raw, list });
  return list;
}

function write(owner: string, list: SocialWork[]) {
  localStorage.setItem(keyOf(owner), JSON.stringify(list));
  listeners.forEach((l) => l());
}

/** I lavori dai social dell'account (owner = id utente, oppure "demo"). */
export function useSocialWorks(owner: string | null) {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => e.key?.startsWith("reelhub.social.") && l();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => (owner ? read(owner) : EMPTY),
    () => EMPTY,
  );

  /** Aggiunge il link (se non c'è già) e poi cerca titolo e anteprima. Restituisce false se il link non è valido. */
  const add = (raw: string): "ok" | "doppio" | "non-valido" => {
    if (!owner) return "non-valido";
    const p = parseSocialLink(raw);
    if (!p) return "non-valido";
    const current = read(owner);
    if (current.some((w) => w.url === p.url)) return "doppio";
    const work: SocialWork = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      url: p.url,
      platform: p.platform,
      title: null,
      author: null,
      thumb: p.youtubeId ? `https://i.ytimg.com/vi/${p.youtubeId}/hqdefault.jpg` : null,
      addedAt: Date.now(),
    };
    write(owner, [work, ...current]);
    void fetch(`/api/oembed?url=${encodeURIComponent(p.url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { title?: string; author?: string; thumbnail?: string } | null) => {
        if (!d) return;
        write(
          owner,
          read(owner).map((w) =>
            w.id === work.id
              ? { ...w, title: d.title ?? w.title, author: d.author ?? w.author, thumb: w.thumb ?? d.thumbnail ?? null }
              : w,
          ),
        );
      })
      .catch(() => {});
    return "ok";
  };

  const remove = (id: string) => {
    if (owner)
      write(
        owner,
        read(owner).filter((w) => w.id !== id),
      );
  };

  return { works: list, add, remove };
}

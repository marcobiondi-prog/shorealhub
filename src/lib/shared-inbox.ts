"use client";

/** File e link arrivati con "Condividi verso Reelhub": li salva il service worker, qui si leggono una volta. */

const SHARE_CACHE = "reelhub-condivisi";

export type SharedInbox = { files: File[]; links: string[] };

export async function takeSharedInbox(): Promise<SharedInbox> {
  const empty = { files: [], links: [] };
  if (typeof caches === "undefined") return empty;
  try {
    if (!(await caches.has(SHARE_CACHE))) return empty;
    const cache = await caches.open(SHARE_CACHE);
    const info = await cache.match("/condividi/info");
    const { files: count = 0, links = [] } = info ? ((await info.json()) as { files?: number; links?: string[] }) : {};
    const files: File[] = [];
    for (let i = 0; i < count; i++) {
      const res = await cache.match(`/condividi/file/${i}`);
      if (!res) continue;
      const blob = await res.blob();
      const name = decodeURIComponent(res.headers.get("X-Name") ?? `condiviso-${i + 1}`);
      files.push(new File([blob], name, { type: blob.type }));
    }
    await caches.delete(SHARE_CACHE);
    return { files, links };
  } catch {
    return empty;
  }
}

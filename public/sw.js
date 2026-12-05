// Service worker di Reelhub: rende l'app installabile e mostra una pagina offline senza rete.
// Non mette in cache pagine con dati personali né chiamate a Supabase: solo file statici.
// Le altre cache (file di Google Drive, modello di analisi) non si toccano.
const VERSION = "reelhub-v2";
// File e link condivisi da altre app: restano qui finché il Generatore non li prende.
const SHARE_CACHE = "reelhub-condivisi";
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("reelhub-v") && k !== VERSION).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Riceve ciò che arriva da "Condividi" (share_target del manifest) e apre il Generatore. */
async function receiveShare(req) {
  try {
    const form = await req.formData();
    await caches.delete(SHARE_CACHE);
    const cache = await caches.open(SHARE_CACHE);
    const files = form.getAll("media").filter((f) => typeof f !== "string" && f.size > 0);
    await Promise.all(
      files.map((f, i) =>
        cache.put(
          `/condividi/file/${i}`,
          new Response(f, {
            headers: { "Content-Type": f.type || "application/octet-stream", "X-Name": encodeURIComponent(f.name) },
          }),
        ),
      ),
    );
    const text = ["title", "text", "url"].map((k) => form.get(k) || "").join(" ");
    const links = Array.from(new Set(text.match(/https?:\/\/[^\s<>"']+/g) || []));
    await cache.put(
      "/condividi/info",
      new Response(JSON.stringify({ files: files.length, links }), { headers: { "Content-Type": "application/json" } }),
    );
  } catch {
    // Se qualcosa va storto il Generatore lo dice: nessun file trovato.
  }
  return Response.redirect("/generatore?condivisi=1", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === "POST" && url.pathname === "/condividi") {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") return;

  // Pagine: sempre dalla rete; senza rete, la pagina offline.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // File statici con nome versionato e icone: prima la cache, poi la rete.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

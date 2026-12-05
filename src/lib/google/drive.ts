"use client";

import { useSyncExternalStore } from "react";

/**
 * Google Drive nel browser: i file dell'app stanno nella cartella «Reelhub» del Drive dell'utente.
 * I percorsi salvati nel database hanno la forma "gdrive:<id del file>".
 * Google non permette di riprodurre un video del Drive direttamente in una pagina: ogni file si scarica la
 * prima volta e si tiene nella cache del browser (Cache Storage), poi si usa un URL locale (blob:).
 */

const API = "https://www.googleapis.com";
const FOLDER_NAME = "Reelhub";
const CACHE = "reelhub-drive-v1";
const PREF_KEY = "reelhub.drive.uploads";

export const DRIVE_PREFIX = "gdrive:";
export const isDrivePath = (p: string | null | undefined) => !!p && p.startsWith(DRIVE_PREFIX);
export const driveId = (p: string) => p.slice(DRIVE_PREFIX.length);

export type DriveState = {
  /** null finché non si sa. */
  connected: boolean | null;
  configured: boolean;
  quota?: { usage: number; limit: number | null };
};

let state: DriveState = { connected: null, configured: true };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const setState = (patch: Partial<DriveState>) => {
  state = { ...state, ...patch };
  emit();
};

let token: { value: string; until: number; scope: string } | null = null;
let tokenRequest: Promise<string | null> | null = null;

/** Permesso breve per le API di Google Drive; null se Drive non è collegato. */
export function driveToken(): Promise<string | null> {
  if (token && token.until > Date.now() + 60_000) return Promise.resolve(token.value);
  tokenRequest ??= (async () => {
    try {
      const r = await fetch("/api/google/token", { method: "POST" });
      const d = (await r.json()) as {
        connected?: boolean;
        configured?: boolean;
        access_token?: string;
        expires_in?: number;
        scope?: string;
      };
      if (!d.connected || !d.access_token) {
        token = null;
        setState({ connected: false, configured: d.configured !== false });
        return null;
      }
      token = { value: d.access_token, until: Date.now() + (d.expires_in ?? 3600) * 1000, scope: d.scope ?? "" };
      if (state.connected !== true) setState({ connected: true, configured: true });
      return token.value;
    } catch {
      return null;
    } finally {
      tokenRequest = null;
    }
  })();
  return tokenRequest;
}

/** Il collegamento comprende anche Google Foto? (chi ha collegato Drive prima deve ricollegare una volta) */
export async function photosAllowed() {
  if (!(await driveToken())) return false;
  return !!token?.scope.includes("photospicker.mediaitems.readonly");
}

/** Scarica un file del Drive scelto dall'utente (il permesso drive.file lo copre dopo la scelta nel selettore). */
export async function downloadDriveFile(id: string): Promise<Blob> {
  const r = await api(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`);
  if (!r.ok) throw await driveError(r, "Download");
  return r.blob();
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const t = await driveToken();
  if (!t) throw new Error("Google Drive non è collegato: collegalo dal Profilo.");
  const r = await fetch(path.startsWith("http") ? path : API + path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` },
  });
  if (r.status === 401) token = null;
  return r;
}

const driveError = async (r: Response, what: string) => {
  const d = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (r.status === 403 && /quota|storage/i.test(d?.error?.message ?? ""))
    return new Error("Spazio di Google Drive esaurito: libera spazio nel tuo account Google.");
  return new Error(`${what} su Google Drive non riuscito (${r.status}).`);
};

/** Stato del collegamento e spazio del Drive: si aggiorna leggendolo da Google. */
export async function refreshDrive() {
  const t = await driveToken();
  if (!t) return;
  const r = await api("/drive/v3/about?fields=storageQuota");
  if (!r.ok) return;
  const q = ((await r.json()) as { storageQuota?: { usage?: string; limit?: string } }).storageQuota;
  setState({ quota: { usage: Number(q?.usage ?? 0), limit: q?.limit ? Number(q.limit) : null } });
}

export function useDrive() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

/** Nuovi file su Drive: preferenza di questo dispositivo, attiva di default una volta collegato. */
export const driveUploadsWanted = () => typeof window !== "undefined" && localStorage.getItem(PREF_KEY) !== "0";
export function setDriveUploadsWanted(v: boolean) {
  localStorage.setItem(PREF_KEY, v ? "1" : "0");
  emit();
}
export function useDriveUploads() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    driveUploadsWanted,
    () => true,
  );
}

/** I nuovi file vanno su Drive? Sì se collegato e voluto. */
export async function uploadsGoToDrive() {
  if (!driveUploadsWanted()) return false;
  return !!(await driveToken());
}

/** Rilegge da capo lo stato del collegamento (dopo il ritorno dalla finestra di Google). */
export function recheckDrive() {
  token = null;
  return refreshDrive();
}

/**
 * Apre la pagina di Google in una finestra separata. Se il browser la blocca, apre la pagina qui.
 * Restituisce true se si è aperta la finestra.
 */
export function openConnectWindow(params: Record<string, string>) {
  const url = (extra: Record<string, string>) =>
    `${window.location.origin}/api/google/connect?${new URLSearchParams({ next: "/profilo", ...params, ...extra }).toString()}`;
  const w = 500;
  const h = 680;
  const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
  const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
  const win = window.open(
    url({ finestra: "1" }),
    "reelhub-google",
    `popup=yes,width=${w},height=${h},left=${left},top=${top}`,
  );
  if (win) {
    win.focus();
    return true;
  }
  window.location.href = url({});
  return false;
}

/** Ascolta l'esito dalla finestra di Google. */
export function onConnectResult(cb: (result: string) => void) {
  const handle = (d: unknown) => {
    const m = d as { type?: string; result?: string } | null;
    if (m?.type === "reelhub-drive" && typeof m.result === "string") cb(m.result);
  };
  const onMessage = (e: MessageEvent) => e.origin === window.location.origin && handle(e.data);
  window.addEventListener("message", onMessage);
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel("reelhub-drive");
    channel.onmessage = (e) => handle(e.data);
  } catch {
    /* browser senza BroadcastChannel: resta il messaggio diretto */
  }
  return () => {
    window.removeEventListener("message", onMessage);
    channel?.close();
  };
}

export async function disconnectDrive() {
  await fetch("/api/google/disconnect", { method: "POST" });
  token = null;
  setState({ connected: false, quota: undefined });
}

let folderRequest: Promise<string> | null = null;
/** Cartella «Reelhub» nel Drive (la crea la prima volta). */
function folder(): Promise<string> {
  folderRequest ??= (async () => {
    const q = encodeURIComponent(
      `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    );
    const found = await api(`/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
    if (found.ok) {
      const id = ((await found.json()) as { files?: { id: string }[] }).files?.[0]?.id;
      if (id) return id;
    }
    const made = await api("/drive/v3/files?fields=id", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    });
    if (!made.ok) throw await driveError(made, "Creazione della cartella");
    return ((await made.json()) as { id: string }).id;
  })().catch((e) => {
    folderRequest = null;
    throw e;
  });
  return folderRequest;
}

/** Carica un file nella cartella Reelhub, con avanzamento; restituisce il percorso "gdrive:<id>". */
export async function uploadToDrive(
  file: Blob,
  name: string,
  onProgress?: (sent: number, total: number) => void,
): Promise<string> {
  const parent = await folder();
  const type = file.type || "application/octet-stream";
  const start = await api("/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": type,
      "x-upload-content-length": String(file.size),
    },
    body: JSON.stringify({ name, parents: [parent] }),
  });
  const location = start.headers.get("location");
  if (!start.ok || !location) throw await driveError(start, "Caricamento");
  const id = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", location);
    xhr.setRequestHeader("content-type", type);
    xhr.upload.onprogress = (e) => onProgress?.(e.loaded, e.total || file.size);
    xhr.onload = () => {
      try {
        const d = JSON.parse(xhr.responseText) as { id?: string };
        if (xhr.status >= 200 && xhr.status < 300 && d.id) resolve(d.id);
        else reject(new Error(`Caricamento su Google Drive non riuscito (${xhr.status}).`));
      } catch {
        reject(new Error("Caricamento su Google Drive non riuscito."));
      }
    };
    xhr.onerror = () => reject(new Error("Connessione interrotta durante il caricamento su Google Drive."));
    xhr.send(file);
  });
  void cachePut(id, file);
  void refreshDrive();
  return DRIVE_PREFIX + id;
}

export async function deleteFromDrive(path: string) {
  const r = await api(`/drive/v3/files/${driveId(path)}`, { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw await driveError(r, "Eliminazione");
  void cacheDelete(driveId(path));
  void refreshDrive();
}

const cacheKey = (id: string) => `https://drive-cache.reelhub/${id}`;
async function cachePut(id: string, blob: Blob) {
  try {
    const c = await caches.open(CACHE);
    await c.put(cacheKey(id), new Response(blob, { headers: { "content-type": blob.type } }));
  } catch {
    /* cache non disponibile (navigazione privata): si riscarica la prossima volta */
  }
}
async function cacheDelete(id: string) {
  try {
    await (await caches.open(CACHE)).delete(cacheKey(id));
  } catch {
    /* niente da fare */
  }
}

const objectUrls = new Map<string, Promise<string>>();

/** URL locale (blob:) di un file del Drive: dalla cache del browser o scaricandolo una volta. */
export function driveObjectUrl(path: string): Promise<string> {
  const id = driveId(path);
  let p = objectUrls.get(id);
  if (!p) {
    p = (async () => {
      try {
        const hit = await (await caches.open(CACHE)).match(cacheKey(id));
        if (hit) return URL.createObjectURL(await hit.blob());
      } catch {
        /* senza cache si scarica */
      }
      const r = await api(`/drive/v3/files/${id}?alt=media`);
      if (!r.ok) throw await driveError(r, "Lettura");
      const blob = await r.blob();
      void cachePut(id, blob);
      return URL.createObjectURL(blob);
    })();
    p.catch(() => objectUrls.delete(id));
    objectUrls.set(id, p);
  }
  return p;
}

/** Scarica un file del Drive come Blob (per lo spostamento o l'esportazione). */
export async function driveBlob(path: string): Promise<Blob> {
  const url = await driveObjectUrl(path);
  return (await fetch(url)).blob();
}

/**
 * Rende leggibile a chiunque abbia il link un file caricato dall'app (permesso consentito da drive.file)
 * e restituisce il link per aprirlo.
 */
export async function shareDriveFile(path: string): Promise<string> {
  const id = driveId(path);
  const p = await api(`/drive/v3/files/${id}/permissions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
  if (!p.ok) throw await driveError(p, "Condivisione");
  const r = await api(`/drive/v3/files/${id}?fields=webViewLink`);
  if (!r.ok) throw await driveError(r, "Lettura del link");
  const d = (await r.json()) as { webViewLink?: string };
  return d.webViewLink ?? `https://drive.google.com/file/d/${id}/view`;
}

"use client";

import { PHOTO_TYPES } from "@/lib/photo-video";
import { downloadDriveFile, driveToken } from "./drive";

/**
 * Selettori di Google per importare lavori: Google Drive (Picker API) e Google Foto (Photos Picker API).
 * L'utente sceglie i file nelle pagine di Google; Reelhub riceve solo quelli scelti e li scarica nel browser.
 */

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_API_KEY ?? "";
const APP_ID = process.env.NEXT_PUBLIC_GOOGLE_APP_ID ?? "";
export const pickersConfigured = !!API_KEY && !!APP_ID;

export type PickProgress = (text: string) => void;
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"];

/* ---------- Google Drive ---------- */

type PickerDoc = { id: string; name: string; mimeType: string };
type PickerApi = {
  ViewId: { DOCS: string };
  Feature: { MULTISELECT_ENABLED: string; SUPPORT_DRIVES: string };
  Action: { PICKED: string; CANCEL: string };
  DocsView: new (id: string) => {
    setMimeTypes(t: string): unknown;
    setIncludeFolders(v: boolean): unknown;
    setSelectFolderEnabled(v: boolean): unknown;
    setMode(m: string): unknown;
  };
  DocsViewMode: { GRID: string };
  PickerBuilder: new () => PickerBuilder;
};
type PickerBuilder = {
  [k: string]: (...a: unknown[]) => PickerBuilder;
} & { build(): { setVisible(v: boolean): void } };
type Gapi = { load(name: string, cb: () => void): void };

let pickerLoad: Promise<PickerApi> | null = null;
function loadPicker(): Promise<PickerApi> {
  pickerLoad ??= new Promise<PickerApi>((resolve, reject) => {
    const done = () =>
      (window as unknown as { gapi: Gapi }).gapi.load("picker", () =>
        resolve((window as unknown as { google: { picker: PickerApi } }).google.picker),
      );
    if ((window as unknown as { gapi?: Gapi }).gapi) return done();
    const s = document.createElement("script");
    s.src = "https://apis.google.com/js/api.js";
    s.async = true;
    s.onload = done;
    s.onerror = () => {
      pickerLoad = null;
      reject(new Error("Non riesco a caricare il selettore di Google: controlla la connessione."));
    };
    document.head.appendChild(s);
  });
  return pickerLoad;
}

/** Apre il selettore di Google Drive e restituisce i file scelti, già scaricati. */
export async function pickFromDrive(progress: PickProgress): Promise<File[]> {
  const token = await driveToken();
  if (!token) throw new Error("Collega Google Drive per scegliere i file.");
  const picker = await loadPicker();
  const docs = await new Promise<PickerDoc[]>((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS);
    view.setMimeTypes([...VIDEO_TYPES, ...PHOTO_TYPES].join(","));
    view.setIncludeFolders(true);
    view.setMode(picker.DocsViewMode.GRID);
    new picker.PickerBuilder()
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .enableFeature(picker.Feature.SUPPORT_DRIVES)
      .setOAuthToken(token)
      .setDeveloperKey(API_KEY)
      .setAppId(APP_ID)
      .setLocale("it")
      .setTitle("Scegli video e foto per Reelhub")
      .setOrigin(window.location.origin)
      .setCallback((data: unknown) => {
        const d = data as { action?: string; docs?: PickerDoc[] };
        if (d.action === picker.Action.PICKED) resolve(d.docs ?? []);
        else if (d.action === picker.Action.CANCEL) resolve([]);
      })
      .build()
      .setVisible(true);
  });
  const files: File[] = [];
  for (const [i, doc] of docs.entries()) {
    progress(`Scarico da Google Drive ${i + 1} di ${docs.length}: ${doc.name}`);
    const blob = await downloadDriveFile(doc.id);
    files.push(new File([blob], doc.name, { type: doc.mimeType || blob.type }));
  }
  return files;
}

/* ---------- Google Foto ---------- */

const PHOTOS = "https://photospicker.googleapis.com/v1";
type Session = {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
};
type MediaItem = {
  id: string;
  type?: "PHOTO" | "VIDEO";
  mediaFile: { baseUrl: string; mimeType: string; filename: string };
};

export class PhotosPermissionError extends Error {}

const seconds = (d: string | undefined, fallback: number) => {
  const n = parseFloat(d ?? "");
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Google Foto: crea una sessione, apre la pagina di Google per scegliere (in `win`, già aperta al tocco),
 * aspetta la scelta e scarica i file.
 */
export async function pickFromPhotos(win: Window | null, progress: PickProgress, signal: AbortSignal): Promise<File[]> {
  const token = await driveToken();
  if (!token) throw new PhotosPermissionError("Collega il tuo account Google.");
  const auth = { Authorization: `Bearer ${token}` };
  const made = await fetch(`${PHOTOS}/sessions`, { method: "POST", headers: auth });
  if (made.status === 401 || made.status === 403) throw new PhotosPermissionError("Serve il permesso per Google Foto.");
  if (!made.ok) throw new Error(`Google Foto non risponde (${made.status}).`);
  const session = (await made.json()) as Session;
  const url = `${session.pickerUri}/autoclose`;
  if (win && !win.closed) win.location.href = url;
  else if (!window.open(url, "_blank")) throw new Error("Il browser ha bloccato la finestra di Google Foto.");

  try {
    progress("Scegli foto e video nella pagina di Google Foto, poi tocca Fine.");
    const until = Date.now() + seconds(session.pollingConfig?.timeoutIn, 1800) * 1000;
    let s = session;
    while (!s.mediaItemsSet) {
      if (signal.aborted) return [];
      if (Date.now() > until) throw new Error("Tempo scaduto: riprova a scegliere da Google Foto.");
      await new Promise((r) => setTimeout(r, Math.max(2, seconds(s.pollingConfig?.pollInterval, 3)) * 1000));
      const r = await fetch(`${PHOTOS}/sessions/${session.id}`, { headers: auth });
      if (r.ok) s = (await r.json()) as Session;
    }

    const items: MediaItem[] = [];
    let page = "";
    do {
      const r = await fetch(
        `${PHOTOS}/mediaItems?sessionId=${session.id}&pageSize=100${page ? `&pageToken=${page}` : ""}`,
        { headers: auth },
      );
      if (!r.ok) throw new Error(`Non riesco a leggere la scelta (${r.status}).`);
      const d = (await r.json()) as { mediaItems?: MediaItem[]; nextPageToken?: string };
      items.push(...(d.mediaItems ?? []));
      page = d.nextPageToken ?? "";
    } while (page);

    const files: File[] = [];
    for (const [i, it] of items.entries()) {
      if (signal.aborted) break;
      progress(`Scarico da Google Foto ${i + 1} di ${items.length}: ${it.mediaFile.filename}`);
      const video = it.type === "VIDEO" || it.mediaFile.mimeType.startsWith("video/");
      const src = `${it.mediaFile.baseUrl}=${video ? "dv" : "d"}`;
      let blob: Blob;
      try {
        const r = await fetch(src, { headers: auth });
        if (!r.ok) throw new Error(String(r.status));
        blob = await r.blob();
      } catch {
        // Il browser non può scaricarlo direttamente: passa dal server di Reelhub.
        const r = await fetch(`/api/google/foto?u=${encodeURIComponent(src)}`);
        if (!r.ok) throw new Error(`Download di ${it.mediaFile.filename} non riuscito.`);
        blob = await r.blob();
      }
      files.push(new File([blob], it.mediaFile.filename, { type: it.mediaFile.mimeType || blob.type }));
    }
    return files;
  } finally {
    void fetch(`${PHOTOS}/sessions/${session.id}`, { method: "DELETE", headers: auth }).catch(() => {});
  }
}

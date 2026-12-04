import { getBrowserSupabase } from "./client";
import { supabaseKey } from "./env";

/**
 * Carica un file nello Storage mostrando l'avanzamento: chiede un URL firmato e invia i byte
 * con XMLHttpRequest, l'unica API del browser che riporta il progresso dell'invio.
 */
export async function uploadWithProgress(
  bucket: string,
  path: string,
  file: Blob,
  onProgress?: (sent: number, total: number) => void,
) {
  const supabase = getBrowserSupabase();
  if (!supabase) throw new Error("Supabase non configurato");
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) throw error ?? new Error("Caricamento non autorizzato");

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", data.signedUrl);
    xhr.setRequestHeader("apikey", supabaseKey);
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => onProgress?.(e.loaded, e.lengthComputable ? e.total : file.size);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Errore ${xhr.status}`;
      try {
        const body = JSON.parse(xhr.responseText);
        message = body.message ?? body.error ?? message;
      } catch {}
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("Failed to fetch"));
    xhr.send(file);
  });
}

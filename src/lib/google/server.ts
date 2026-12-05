import { getServerSupabase } from "@/lib/supabase/server";

/**
 * Collegamento a Google Drive, lato server. Il permesso è `drive.file`: l'app vede solo i file che crea.
 * La chiave di rinnovo (refresh token) resta in un cookie httpOnly legato all'utente: il browser non la legge
 * mai, riceve solo permessi brevi (un'ora) da /api/google/token.
 */

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
/** Google Foto: solo le foto e i video che l'utente sceglie nel selettore di Google. */
export const PHOTOS_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";
export const RT_COOKIE = "reelhub_gdrive";
export const STATE_COOKIE = "reelhub_gdrive_state";
export const COOKIE_PATH = "/api/google";

export function googleConfig() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export async function currentUserId(): Promise<string | null> {
  const supabase = await getServerSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
}

/** Il cookie contiene "idUtente.refreshToken": un altro utente sullo stesso browser non può usarlo. */
export const packToken = (userId: string, rt: string) => `${userId}.${rt}`;
export function unpackToken(value: string | undefined, userId: string): string | null {
  if (!value) return null;
  const i = value.indexOf(".");
  return i > 0 && value.slice(0, i) === userId ? value.slice(i + 1) : null;
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: COOKIE_PATH,
  maxAge,
});

/** Permesso breve (un'ora) a partire dalla chiave di rinnovo. */
export async function refreshAccessToken(config: { id: string; secret: string }, rt: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.id,
      client_secret: config.secret,
      refresh_token: rt,
      grant_type: "refresh_token",
    }),
  });
  const data = (await r.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
  };
  return { ok: r.ok && !!data.access_token, ...data };
}

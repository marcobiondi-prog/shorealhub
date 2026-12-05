import { currentUserId, packToken, unpackToken } from "@/lib/google/server";

/**
 * Collegamento a Vimeo, lato server. Il token di Vimeo non scade: resta in un cookie httpOnly legato
 * all'utente (come per Google), il browser non lo vede mai.
 */

export const VIMEO_COOKIE = "reelhub_vimeo";
export const VIMEO_STATE = "reelhub_vimeo_state";
export const VIMEO_PATH = "/api/vimeo";
export const VIMEO_API = "https://api.vimeo.com";

export function vimeoConfig() {
  const id = process.env.VIMEO_CLIENT_ID;
  const secret = process.env.VIMEO_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export const vimeoCookie = (maxAge: number) => ({
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: VIMEO_PATH,
  maxAge,
});

export { currentUserId, packToken };

/** Token dell'utente collegato, oppure null. */
export async function vimeoToken(cookie: string | undefined) {
  const userId = await currentUserId();
  return userId ? unpackToken(cookie, userId) : null;
}

export const vimeoHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.vimeo.*+json;version=3.4",
});

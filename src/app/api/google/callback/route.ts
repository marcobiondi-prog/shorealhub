import { NextResponse, type NextRequest } from "next/server";
import {
  cookieOptions,
  currentUserId,
  DRIVE_SCOPE,
  googleConfig,
  packToken,
  RT_COOKIE,
  STATE_COOKIE,
} from "@/lib/google/server";

/** Ritorno da Google: scambia il codice con la chiave di rinnovo e la conserva in un cookie httpOnly. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const [state, savedNext] = (request.cookies.get(STATE_COOKIE)?.value ?? "").split("|");
  const next = savedNext?.startsWith("/") && !savedNext.startsWith("//") ? savedNext : "/profilo";
  const back = (msg: string) => {
    const res = NextResponse.redirect(`${origin}${next}?drive=${encodeURIComponent(msg)}`);
    res.cookies.set(STATE_COOKIE, "", cookieOptions(0));
    return res;
  };

  if (searchParams.get("error")) return back("annullato");
  const code = searchParams.get("code");
  if (!code || !state || searchParams.get("state") !== state) return back("errore");
  const config = googleConfig();
  const userId = await currentUserId();
  if (!config || !userId) return back("errore");
  // Il permesso per Drive deve essere stato concesso (Google permette di togliere la spunta).
  if (!(searchParams.get("scope") ?? "").split(" ").includes(DRIVE_SCOPE)) return back("permesso-mancante");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.id,
      client_secret: config.secret,
      redirect_uri: `${origin}/api/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const data = (await r.json().catch(() => ({}))) as { refresh_token?: string };
  if (!r.ok || !data.refresh_token) return back("errore");

  const res = back("collegato");
  res.cookies.set(RT_COOKIE, packToken(userId, data.refresh_token), cookieOptions(60 * 60 * 24 * 365));
  return res;
}

import { NextResponse, type NextRequest } from "next/server";
import {
  currentUserId,
  packToken,
  VIMEO_API,
  VIMEO_COOKIE,
  VIMEO_PATH,
  VIMEO_STATE,
  vimeoConfig,
  vimeoCookie,
} from "@/lib/vimeo/server";

/** Ritorno da Vimeo: scambia il codice con il token e lo conserva in un cookie httpOnly. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const [state, base] = (request.cookies.get(VIMEO_STATE)?.value ?? "").split("|");
  const back = (msg: string) => {
    const res = NextResponse.redirect(`${origin}/generatore?vimeo=${msg}`);
    res.cookies.set(VIMEO_STATE, "", vimeoCookie(0));
    return res;
  };

  const error = searchParams.get("error");
  // Account gratuito: niente permesso per scaricare i file, si riprova con i soli permessi di lettura.
  if (error && base !== "1" && /scope/i.test(error))
    return NextResponse.redirect(`${origin}${VIMEO_PATH}/connect?base=1`);
  if (error) return back("annullato");
  const code = searchParams.get("code");
  if (!code || !state || searchParams.get("state") !== state) return back("errore-stato");
  const config = vimeoConfig();
  const userId = await currentUserId();
  if (!config) return back("non-configurato");
  if (!userId) return back("errore-sessione");

  const r = await fetch(`${VIMEO_API}/oauth/access_token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.id}:${config.secret}`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/vnd.vimeo.*+json;version=3.4",
    },
    body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: `${origin}${VIMEO_PATH}/callback` }),
  });
  const data = (await r.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!r.ok || !data.access_token) {
    // Solo il codice d'errore, mai chiavi o token.
    console.warn("Vimeo: scambio del codice non riuscito", { status: r.status, error: data.error ?? null });
    return back(r.status === 401 ? "errore-chiavi" : "errore");
  }
  const res = back("collegato");
  res.cookies.set(VIMEO_COOKIE, packToken(userId, data.access_token), vimeoCookie(60 * 60 * 24 * 365));
  return res;
}

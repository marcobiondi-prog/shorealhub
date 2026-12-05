import { NextResponse, type NextRequest } from "next/server";
import {
  COOKIE_PATH,
  cookieOptions,
  currentUserId,
  DRIVE_SCOPE,
  googleConfig,
  PHOTOS_SCOPE,
  STATE_COOKIE,
} from "@/lib/google/server";

/**
 * Avvia il collegamento: porta alla pagina di consenso di Google.
 * `account`: email scelta nel cassetto dell'app (Google salta la scelta dell'account);
 * `altro=1`: l'utente vuole un altro account, Google mostra la sua lista.
 * `finestra=1`: aperto in una finestra separata; alla fine la finestra avvisa l'app e si chiude.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const rawNext = searchParams.get("next") ?? "/profilo";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/profilo";
  const back = (msg: string) => NextResponse.redirect(`${origin}${next}?drive=${encodeURIComponent(msg)}`);

  const config = googleConfig();
  if (!config) return back("non-configurato");
  const userId = await currentUserId();
  if (!userId) return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent(next)}`);

  const state = crypto.randomUUID();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  const account = searchParams.get("account") ?? "";
  const hint = /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(account) ? account : null;
  const other = searchParams.get("altro") === "1";
  url.search = new URLSearchParams({
    client_id: config.id,
    redirect_uri: `${origin}/api/google/callback`,
    response_type: "code",
    // Google Foto è un permesso "sensibile": si chiede solo quando serve (`foto=1`), così Drive non mostra avvisi.
    scope: searchParams.get("foto") === "1" ? `${DRIVE_SCOPE} ${PHOTOS_SCOPE}` : DRIVE_SCOPE,
    access_type: "offline",
    prompt: other ? "select_account consent" : "consent",
    ...(hint && !other ? { login_hint: hint } : {}),
    include_granted_scopes: "true",
    state,
  }).toString();
  const res = NextResponse.redirect(url.toString());
  const popup = searchParams.get("finestra") === "1" ? "1" : "0";
  res.cookies.set(STATE_COOKIE, `${state}|${next}|${popup}`, { ...cookieOptions(600), path: COOKIE_PATH });
  return res;
}

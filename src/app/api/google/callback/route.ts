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
  const [state, savedNext, popup] = (request.cookies.get(STATE_COOKIE)?.value ?? "").split("|");
  const next = savedNext?.startsWith("/") && !savedNext.startsWith("//") ? savedNext : "/profilo";
  const back = (msg: string) => {
    const target = `${origin}${next}?drive=${encodeURIComponent(msg)}`;
    const res = popup === "1" || popup === "2" ? windowDone(msg, target, popup === "2") : NextResponse.redirect(target);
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

const DONE_TEXT: Record<string, string> = {
  collegato: "Google Drive collegato.",
  annullato: "Collegamento annullato.",
  "permesso-mancante": "Serve il permesso per i file di Drive.",
  errore: "Collegamento non riuscito.",
};

/** Fine nella finestra separata: avvisa l'app (stessa origine) e prova a chiudersi. */
function windowDone(msg: string, target: string, inChrome: boolean) {
  const text = DONE_TEXT[msg] ?? DONE_TEXT.errore;
  // In Chrome (aperto dall'app installata) la scheda non si chiude da sola: si torna all'app.
  const hint = inChrome
    ? "Torna all'app Reelhub: si aggiorna da sola. Puoi chiudere questa scheda."
    : "Puoi chiudere questa finestra e tornare a Reelhub.";
  const link = inChrome ? "Continua qui nel browser" : "Torna a Reelhub";
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reelhub</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#1e1f24;color:#e9ecf2;font:16px system-ui,sans-serif;text-align:center}
a{display:inline-block;margin-top:16px;padding:12px 18px;border-radius:10px;background:#3b6fe0;color:#fff;text-decoration:none;font-weight:600}p{color:#a9b0bd;font-size:14px}</style></head>
<body><main><h1 style="font-size:20px">${text}</h1><p>${hint}</p><a href="${target}">${link}</a></main>
<script>(function(){var m={type:"reelhub-drive",result:${JSON.stringify(msg)}};
try{new BroadcastChannel("reelhub-drive").postMessage(m)}catch(e){}
try{window.opener&&window.opener.postMessage(m,location.origin)}catch(e){}
setTimeout(function(){window.close()},400)})()</script></body></html>`;
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

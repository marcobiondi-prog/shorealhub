import { NextResponse, type NextRequest } from "next/server";
import { currentUserId, VIMEO_PATH, VIMEO_STATE, vimeoConfig, vimeoCookie } from "@/lib/vimeo/server";

/**
 * Avvia il collegamento con Vimeo. Chiede anche `video_files` (scaricare i propri video, solo account a pagamento);
 * se Vimeo lo rifiuta si riprova senza (`base=1`) e i video restano importabili come riferimento.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const back = (msg: string) => NextResponse.redirect(`${origin}/generatore?vimeo=${msg}`);
  const config = vimeoConfig();
  if (!config) return back("non-configurato");
  if (!(await currentUserId())) return NextResponse.redirect(`${origin}/login?next=/generatore`);

  const base = searchParams.get("base") === "1";
  const state = crypto.randomUUID();
  const url = new URL("https://api.vimeo.com/oauth/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.id,
    redirect_uri: `${origin}${VIMEO_PATH}/callback`,
    scope: base ? "public private" : "public private video_files",
    state,
  }).toString();
  const res = NextResponse.redirect(url.toString());
  res.cookies.set(VIMEO_STATE, `${state}|${base ? 1 : 0}`, vimeoCookie(600));
  return res;
}

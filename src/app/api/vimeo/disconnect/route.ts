import { NextResponse, type NextRequest } from "next/server";
import { VIMEO_API, VIMEO_COOKIE, vimeoCookie, vimeoHeaders, vimeoToken } from "@/lib/vimeo/server";

/** Scollega Vimeo: revoca il token e cancella il cookie. */
export async function POST(request: NextRequest) {
  const token = await vimeoToken(request.cookies.get(VIMEO_COOKIE)?.value);
  if (token) await fetch(`${VIMEO_API}/tokens`, { method: "DELETE", headers: vimeoHeaders(token) }).catch(() => {});
  const res = NextResponse.json({ ok: true });
  res.cookies.set(VIMEO_COOKIE, "", vimeoCookie(0));
  return res;
}

import { NextResponse, type NextRequest } from "next/server";
import {
  cookieOptions,
  currentUserId,
  googleConfig,
  refreshAccessToken,
  RT_COOKIE,
  unpackToken,
} from "@/lib/google/server";

/** Permesso breve (un'ora) per Google Drive e Google Foto, rinnovato con la chiave conservata nel cookie. */
export async function POST(request: NextRequest) {
  const config = googleConfig();
  if (!config) return NextResponse.json({ connected: false, configured: false }, { status: 200 });
  const userId = await currentUserId();
  const rt = userId ? unpackToken(request.cookies.get(RT_COOKIE)?.value, userId) : null;
  if (!rt) return NextResponse.json({ connected: false, configured: true }, { status: 200 });

  const data = await refreshAccessToken(config, rt);
  if (!data.ok || !data.access_token) {
    // Collegamento revocato da Google (o scaduto): si toglie il cookie e si chiede di ricollegare.
    const res = NextResponse.json({ connected: false, configured: true, revoked: true }, { status: 200 });
    if (data.error === "invalid_grant") res.cookies.set(RT_COOKIE, "", cookieOptions(0));
    return res;
  }
  return NextResponse.json(
    {
      connected: true,
      configured: true,
      access_token: data.access_token,
      expires_in: data.expires_in ?? 3600,
      scope: data.scope ?? "",
    },
    { headers: { "cache-control": "no-store" } },
  );
}

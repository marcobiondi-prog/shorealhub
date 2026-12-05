import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, currentUserId, googleConfig, RT_COOKIE, unpackToken } from "@/lib/google/server";

/** Permesso breve (un'ora) per Google Drive, rinnovato con la chiave conservata nel cookie. */
export async function POST(request: NextRequest) {
  const config = googleConfig();
  if (!config) return NextResponse.json({ connected: false, configured: false }, { status: 200 });
  const userId = await currentUserId();
  const rt = userId ? unpackToken(request.cookies.get(RT_COOKIE)?.value, userId) : null;
  if (!rt) return NextResponse.json({ connected: false, configured: true }, { status: 200 });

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
  const data = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !data.access_token) {
    // Collegamento revocato da Google (o scaduto): si toglie il cookie e si chiede di ricollegare.
    const res = NextResponse.json({ connected: false, configured: true, revoked: true }, { status: 200 });
    if (data.error === "invalid_grant") res.cookies.set(RT_COOKIE, "", cookieOptions(0));
    return res;
  }
  return NextResponse.json(
    { connected: true, configured: true, access_token: data.access_token, expires_in: data.expires_in ?? 3600 },
    { headers: { "cache-control": "no-store" } },
  );
}

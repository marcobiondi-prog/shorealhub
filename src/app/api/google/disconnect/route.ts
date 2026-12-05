import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, currentUserId, RT_COOKIE, unpackToken } from "@/lib/google/server";

/** Scollega Google Drive: revoca il permesso presso Google e cancella il cookie. I file restano nel Drive. */
export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  const rt = userId ? unpackToken(request.cookies.get(RT_COOKIE)?.value, userId) : null;
  if (rt)
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: rt }),
    }).catch(() => {});
  const res = NextResponse.json({ ok: true });
  res.cookies.set(RT_COOKIE, "", cookieOptions(0));
  return res;
}

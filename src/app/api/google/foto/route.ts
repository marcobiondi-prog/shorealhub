import { NextResponse, type NextRequest } from "next/server";
import { currentUserId, googleConfig, refreshAccessToken, RT_COOKIE, unpackToken } from "@/lib/google/server";

/**
 * Scarica un file scelto in Google Foto quando il browser non può farlo da solo (CORS).
 * Solo indirizzi di Google (googleusercontent.com), con il permesso dell'utente collegato; il file passa in streaming.
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return NextResponse.json({ error: "link-non-valido" }, { status: 400 });
  }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".googleusercontent.com"))
    return NextResponse.json({ error: "non-permesso" }, { status: 400 });

  const config = googleConfig();
  const userId = await currentUserId();
  const rt = config && userId ? unpackToken(request.cookies.get(RT_COOKIE)?.value, userId) : null;
  if (!config || !rt) return NextResponse.json({ error: "non-collegato" }, { status: 401 });
  const token = await refreshAccessToken(config, rt);
  if (!token.access_token) return NextResponse.json({ error: "non-collegato" }, { status: 401 });

  const r = await fetch(url, { headers: { Authorization: `Bearer ${token.access_token}` } });
  if (!r.ok || !r.body) return NextResponse.json({ error: "non-scaricato" }, { status: 502 });
  return new Response(r.body, {
    headers: {
      "content-type": r.headers.get("content-type") ?? "application/octet-stream",
      ...(r.headers.get("content-length") ? { "content-length": r.headers.get("content-length")! } : {}),
      "cache-control": "no-store",
    },
  });
}

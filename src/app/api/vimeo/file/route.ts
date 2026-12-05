import { NextResponse, type NextRequest } from "next/server";
import { VIMEO_API, VIMEO_COOKIE, vimeoHeaders, vimeoToken } from "@/lib/vimeo/server";

type Rendition = { link: string; width?: number; size?: number; type?: string };

/**
 * Scarica un video del proprio account Vimeo (serve il permesso video_files, account a pagamento).
 * Sceglie la versione più grande fino a 1080p e la passa al browser in streaming.
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^\d{1,20}$/.test(id)) return NextResponse.json({ error: "id-non-valido" }, { status: 400 });
  const token = await vimeoToken(request.cookies.get(VIMEO_COOKIE)?.value);
  if (!token) return NextResponse.json({ error: "non-collegato" }, { status: 401 });

  const r = await fetch(`${VIMEO_API}/videos/${id}?fields=name,download`, { headers: vimeoHeaders(token) });
  if (!r.ok) return NextResponse.json({ error: "non-trovato" }, { status: 404 });
  const v = (await r.json()) as { name?: string; download?: Rendition[] };
  const list = (v.download ?? []).filter((d) => d.link?.startsWith("https://"));
  if (!list.length) return NextResponse.json({ error: "non-scaricabile" }, { status: 403 });
  const fit = list.filter((d) => (d.width ?? 0) <= 1920).sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  const pick = fit[0] ?? list.sort((a, b) => (a.width ?? 0) - (b.width ?? 0))[0];

  const file = await fetch(pick.link);
  if (!file.ok || !file.body) return NextResponse.json({ error: "non-scaricato" }, { status: 502 });
  const name = `${(v.name ?? `vimeo-${id}`)
    .replace(/[\\/:*?"<>|]+/g, " ")
    .trim()
    .slice(0, 120)}.mp4`;
  return new Response(file.body, {
    headers: {
      "content-type": "video/mp4",
      ...(file.headers.get("content-length") ? { "content-length": file.headers.get("content-length")! } : {}),
      "x-name": encodeURIComponent(name),
      "cache-control": "no-store",
    },
  });
}

import { connection, NextResponse, type NextRequest } from "next/server";
import { VIMEO_API, VIMEO_COOKIE, vimeoConfig, vimeoHeaders, vimeoToken } from "@/lib/vimeo/server";

type VimeoVideo = {
  uri: string;
  name: string;
  link: string;
  duration: number;
  pictures?: { sizes?: { width: number; link: string }[] };
  download?: { link: string }[];
};

/** I video dell'account Vimeo collegato (50 per pagina), con anteprima e se si possono scaricare. */
export async function GET(request: NextRequest) {
  await connection();
  if (!vimeoConfig()) return NextResponse.json({ configured: false, connected: false });
  const token = await vimeoToken(request.cookies.get(VIMEO_COOKIE)?.value);
  if (!token) return NextResponse.json({ configured: true, connected: false });
  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page")) || 1);
  const fields = "uri,name,link,duration,pictures.sizes,download.link";
  const r = await fetch(`${VIMEO_API}/me/videos?per_page=50&page=${page}&sort=date&fields=${fields}`, {
    headers: vimeoHeaders(token),
  });
  if (r.status === 401) return NextResponse.json({ configured: true, connected: false });
  if (!r.ok) return NextResponse.json({ error: "vimeo-non-risponde" }, { status: 502 });
  const d = (await r.json()) as { data?: VimeoVideo[]; total?: number; paging?: { next?: string | null } };
  const videos = (d.data ?? []).map((v) => {
    const sizes = v.pictures?.sizes ?? [];
    const thumb = sizes.find((s) => s.width >= 640) ?? sizes[sizes.length - 1];
    return {
      id: v.uri.split("/").pop() ?? v.uri,
      name: v.name,
      link: v.link,
      duration: v.duration,
      thumb: thumb?.link ?? null,
      downloadable: (v.download?.length ?? 0) > 0,
    };
  });
  return NextResponse.json(
    { configured: true, connected: true, videos, total: d.total ?? videos.length, more: !!d.paging?.next },
    { headers: { "cache-control": "no-store" } },
  );
}

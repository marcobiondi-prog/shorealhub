import { NextResponse, type NextRequest } from "next/server";

/**
 * Titolo, autore e anteprima di un video pubblico, dagli oEmbed gratuiti e senza chiavi.
 * Solo indirizzi di YouTube, Vimeo e TikTok (Instagram richiede un token di Meta: lì resta il solo link).
 */
const PROVIDERS: { hosts: RegExp; endpoint: string }[] = [
  {
    hosts: /^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)$/,
    endpoint: "https://www.youtube.com/oembed?format=json&url=",
  },
  { hosts: /^(www\.|player\.)?vimeo\.com$/, endpoint: "https://vimeo.com/api/oembed.json?url=" },
  { hosts: /^(www\.|m\.|vm\.)?tiktok\.com$/, endpoint: "https://www.tiktok.com/oembed?url=" },
];

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return NextResponse.json({ error: "link-non-valido" }, { status: 400 });
  }
  const provider = url.protocol === "https:" ? PROVIDERS.find((p) => p.hosts.test(url.hostname)) : undefined;
  if (!provider) return NextResponse.json({ error: "non-supportato" }, { status: 404 });
  try {
    const res = await fetch(provider.endpoint + encodeURIComponent(url.toString()), {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return NextResponse.json({ error: "non-trovato" }, { status: 404 });
    const d = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    const thumb =
      typeof d.thumbnail_url === "string" && d.thumbnail_url.startsWith("https://") ? d.thumbnail_url : undefined;
    return NextResponse.json(
      { title: d.title?.slice(0, 200), author: d.author_name?.slice(0, 120), thumbnail: thumb },
      { headers: { "Cache-Control": "private, max-age=86400" } },
    );
  } catch {
    return NextResponse.json({ error: "non-raggiungibile" }, { status: 502 });
  }
}

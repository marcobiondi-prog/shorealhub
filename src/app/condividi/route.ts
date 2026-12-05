import { NextResponse, type NextRequest } from "next/server";

/**
 * Di norma "Condividi verso Reelhub" lo intercetta il service worker (public/sw.js).
 * Se il service worker non è ancora attivo la richiesta arriva qui: si apre il Generatore con un avviso.
 */
export function POST(request: NextRequest) {
  return NextResponse.redirect(new URL("/generatore?condivisi=0", request.url), 303);
}

export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/generatore", request.url));
}

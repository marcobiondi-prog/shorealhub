import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

/** Riceve il link di conferma email o il ritorno dall'accesso con Google e crea la sessione. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  // Errori restituiti dal provider (per esempio accesso Google annullato).
  const providerError = searchParams.get("error_description");
  if (providerError) return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(providerError)}`);

  const supabase = await getServerSupabase();
  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Link non valido o scaduto.")}`);
}

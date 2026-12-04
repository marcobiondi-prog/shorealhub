"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "./env";

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/** Client Supabase per i componenti client. Restituisce null in modalità demo. */
export function getBrowserSupabase() {
  if (!isSupabaseConfigured) return null;
  client ??= createBrowserClient<Database>(supabaseUrl, supabaseKey);
  return client;
}

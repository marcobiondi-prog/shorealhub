// Le variabili sono pubbliche per design (chiave "publishable"): la sicurezza la danno le policy RLS.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** false finché il progetto Supabase non è configurato: l'app gira in modalità demo con dati di esempio. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const CLIPS_BUCKET = "clips";

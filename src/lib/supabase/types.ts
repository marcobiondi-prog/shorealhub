// Tipi scritti a mano dallo schema in supabase/migrations.
// Quando il progetto esiste, si possono rigenerare con:
//   npx supabase gen types typescript --project-id <ref> > src/lib/supabase/types.ts

export type Plan = "studente" | "pro" | "studio";
export type ClipStatus = "uploaded" | "analyzing" | "ready" | "failed";

export type TimelineEntry = {
  clip_id: string;
  /** Id del segmento (assente nelle versioni create prima del taglio delle clip). */
  seg_id?: string;
  in: number;
  out: number;
  transition: string;
  speed?: number;
  volume?: number;
  color?: { brightness: number; contrast: number; saturation: number };
  look?: string;
  anim?: { in: string; out: string; combo: string; dur: number };
  fx?: string;
  /** Solo sul primo elemento: livelli di testo del reel (lib/text-layers). */
  texts?: unknown[];
  /** Solo sul primo elemento: overlay video (lib/overlays). */
  overlays?: unknown[];
  /** Solo sul primo elemento: tracce audio aggiuntive (lib/audio-layers). */
  audios?: unknown[];
  shapes?: unknown[];
  /** Solo sul primo elemento: segno di uno showreel salvato nella cronologia (lib/history). */
  saved?: unknown;
};

type Table<Row, Required extends keyof Row, Optional extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  display_name: string;
  role: string;
  plan: Plan | null;
  city: string;
  contacts: string;
  /** Foto dell'account Google, scritta solo dal database. */
  avatar_url: string | null;
  /** Amministratore: assegna i piani. Scritto solo dal database. */
  is_admin: boolean;
  created_at: string;
};

export type ExportUsage = { plan: Plan | "free"; used: number; limit: number | null };
export type AdminUserRow = {
  id: string;
  display_name: string;
  email: string;
  plan: Plan | "free";
  is_admin: boolean;
  created_at: string;
  last_sign_in_at: string | null;
};

export type ProjectRow = {
  id: string;
  owner_id: string;
  name: string;
  target_seconds: 30 | 60 | 90;
  style: string;
  titles_enabled: boolean;
  title_text: string;
  subtitle_text: string;
  contacts_text: string;
  music_path: string | null;
  music_name: string | null;
  music_volume: number;
  created_at: string;
  updated_at: string;
};

export type ClipRow = {
  id: string;
  project_id: string;
  owner_id: string;
  name: string;
  storage_path: string;
  duration_seconds: number | null;
  status: ClipStatus;
  score: number | null;
  /** Voti parziali e, dalle analisi più recenti, la curva dei momenti (curve, curve_step, curve_motion). */
  score_breakdown: Record<string, number | number[]> | null;
  tags: string[];
  excluded: boolean;
  thumbnail_path: string | null;
  palette: string[];
  created_at: string;
};

export type ReelVersionRow = {
  id: string;
  project_id: string;
  owner_id: string;
  version: number;
  timeline: TimelineEntry[];
  duration_seconds: number;
  created_at: string;
};

export type ChannelRow = { id: string; topic: string; position: number };

export type ShowcaseCategory = "Commercial" | "Documentario" | "Motion e 3D" | "Studenti";

export type ShowcaseRow = {
  id: string;
  owner_id: string;
  title: string;
  category: ShowcaseCategory;
  video_path: string;
  thumbnail_path: string | null;
  duration_seconds: number;
  width: number;
  height: number;
  created_at: string;
};

export type ShowcaseRankingRow = ShowcaseRow & {
  author_name: string;
  author_role: string;
  votes: number;
  votes_week: number;
};

export type VoteRow = { showcase_id: string; user_id: string; created_at: string };

export type MessageRow = {
  id: string;
  channel_id: string;
  author_id: string;
  body: string;
  showcase_id: string | null;
  audio_path: string | null;
  audio_seconds: number | null;
  created_at: string;
};

export type MessageLikeRow = { message_id: string; user_id: string };

export type NoteRow = {
  id: string;
  room: string;
  author_id: string;
  body: string;
  color: string;
  x: number;
  y: number;
  updated_at: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        "id",
        "display_name" | "role" | "plan" | "city" | "contacts" | "avatar_url" | "is_admin" | "created_at"
      >;
      projects: Table<ProjectRow, "name", Exclude<keyof ProjectRow, "name">>;
      channels: Table<ChannelRow, "id" | "topic", "position">;
      showcase: Table<
        ShowcaseRow,
        "title" | "category" | "video_path",
        Exclude<keyof ShowcaseRow, "title" | "category" | "video_path">
      >;
      votes: Table<VoteRow, "showcase_id", "user_id" | "created_at">;
      messages: Table<
        MessageRow,
        "channel_id" | "body",
        "id" | "author_id" | "showcase_id" | "audio_path" | "audio_seconds" | "created_at"
      >;
      message_likes: Table<MessageLikeRow, "message_id", "user_id">;
      notes: Table<NoteRow, never, Exclude<keyof NoteRow, never>>;
      clips: Table<
        ClipRow,
        "project_id" | "name" | "storage_path",
        | "id"
        | "owner_id"
        | "duration_seconds"
        | "status"
        | "score"
        | "score_breakdown"
        | "tags"
        | "excluded"
        | "thumbnail_path"
        | "palette"
        | "created_at"
      >;
      reel_versions: Table<
        ReelVersionRow,
        "project_id" | "version",
        "id" | "owner_id" | "timeline" | "duration_seconds" | "created_at"
      >;
    };
    Views: { showcase_ranking: { Row: ShowcaseRankingRow; Relationships: [] } };
    Functions: {
      export_usage: { Args: Record<string, never>; Returns: ExportUsage };
      start_export: { Args: { p_project: string; p_version: number; p_quality: string }; Returns: ExportUsage };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      admin_list_users: { Args: Record<string, never>; Returns: AdminUserRow[] };
      admin_set_plan: { Args: { p_user: string; p_plan: string }; Returns: undefined };
    };
    Enums: { plan: Plan; clip_status: ClipStatus };
    CompositeTypes: Record<never, never>;
  };
};

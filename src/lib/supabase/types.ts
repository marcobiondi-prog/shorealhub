// Tipi scritti a mano dallo schema in supabase/migrations.
// Quando il progetto esiste, si possono rigenerare con:
//   npx supabase gen types typescript --project-id <ref> > src/lib/supabase/types.ts

export type Plan = "studente" | "pro" | "studio";
export type ClipStatus = "uploaded" | "analyzing" | "ready" | "failed";

export type TimelineEntry = {
  clip_id: string;
  in: number;
  out: number;
  transition: "taglio" | "dissolvenza" | "whip";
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
  created_at: string;
};

export type ProjectRow = {
  id: string;
  owner_id: string;
  name: string;
  target_seconds: 30 | 60 | 90;
  style: string;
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
  score_breakdown: Record<string, number> | null;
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

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id", "display_name" | "role" | "plan" | "created_at">;
      projects: Table<ProjectRow, "name", "id" | "owner_id" | "target_seconds" | "style" | "created_at" | "updated_at">;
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
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: { plan: Plan; clip_status: ClipStatus };
    CompositeTypes: Record<never, never>;
  };
};

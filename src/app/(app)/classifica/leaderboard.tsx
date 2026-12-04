"use client";

import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { DemoLeaderboard } from "./demo-leaderboard";
import { LiveLeaderboard } from "./live-leaderboard";

export function Leaderboard() {
  if (!isSupabaseConfigured) return <DemoLeaderboard />;
  return (
    <Suspense>
      <LiveLeaderboard />
    </Suspense>
  );
}

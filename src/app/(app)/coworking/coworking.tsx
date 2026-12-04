"use client";

import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { DemoCoworking } from "./demo-coworking";
import { LiveCoworking } from "./live-coworking";

export function Coworking() {
  if (!isSupabaseConfigured) return <DemoCoworking />;
  return (
    <Suspense>
      <LiveCoworking />
    </Suspense>
  );
}

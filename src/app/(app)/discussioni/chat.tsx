"use client";

import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { DemoChat } from "./demo-chat";
import { LiveChat } from "./live-chat";

export function Chat() {
  if (!isSupabaseConfigured) return <DemoChat />;
  return (
    <Suspense>
      <LiveChat />
    </Suspense>
  );
}

"use client";

import { colorOf, initialsOf } from "@/lib/me";
import { getBrowserSupabase } from "./client";
import type { ShowcaseRankingRow } from "./types";

export const SHOWCASE_BUCKET = "showcase";

export function db() {
  const supabase = getBrowserSupabase();
  if (!supabase) throw new Error("Supabase non configurato");
  return supabase;
}

export type Person = { id: string; name: string; role: string; initials: string; color: string; avatar: string | null };

const people = new Map<string, Person>();

/** Profili pubblici, con una piccola cache in memoria. */
export async function loadPeople(ids: string[]): Promise<Map<string, Person>> {
  const missing = [...new Set(ids)].filter((id) => !people.has(id));
  if (missing.length) {
    const { data, error } = await db().from("profiles").select("id, display_name, role, avatar_url").in("id", missing);
    if (error) throw error;
    for (const p of data ?? []) {
      const name = p.display_name || "Utente";
      people.set(p.id, {
        id: p.id,
        name,
        role: p.role,
        initials: initialsOf(name),
        color: colorOf(p.id),
        avatar: p.avatar_url,
      });
    }
  }
  return people;
}

export function personOf(id: string): Person {
  return people.get(id) ?? { id, name: "Utente", role: "", initials: "?", color: colorOf(id), avatar: null };
}

export function showcaseUrl(path: string | null | undefined) {
  if (!path) return undefined;
  return db().storage.from(SHOWCASE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function loadShowcase(ids: string[]): Promise<ShowcaseRankingRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db().from("showcase_ranking").select("*").in("id", ids);
  if (error) throw error;
  return data ?? [];
}

export const formatClock = (iso: string) =>
  new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 864e5);
  if (d.toDateString() === today.toDateString()) return "Oggi";
  if (d.toDateString() === yesterday.toDateString()) return "Ieri";
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

import type { Plan } from "./supabase/types";

/** Piano effettivo: senza abbonamento si è sul Free. */
export type PlanId = Plan | "free";
export type Quality = "720p" | "1080p" | "4K";

export type PlanLimits = {
  /** null = illimitati. */
  reelsPerMonth: number | null;
  maxQuality: Quality;
  editor: boolean;
  /** Pubblicare in Classifica. */
  publish: boolean;
  /** Scrivere nelle Discussioni. */
  post: boolean;
  /** Lavagne nuove che si possono aprire nel Coworking; null = illimitate. */
  ownRooms: number | null;
  /** Analisi avanzata (AI) nel Generatore: solo piani premium. */
  ai: boolean;
};

// Stessi valori di public.plan_limits() nel database, che li fa rispettare.
export const LIMITS: Record<PlanId, PlanLimits> = {
  free: { reelsPerMonth: 1, maxQuality: "720p", editor: false, publish: false, post: false, ownRooms: 0, ai: false },
  studente: {
    reelsPerMonth: 3,
    maxQuality: "1080p",
    editor: false,
    publish: false,
    post: true,
    ownRooms: 1,
    ai: false,
  },
  pro: { reelsPerMonth: null, maxQuality: "4K", editor: true, publish: true, post: true, ownRooms: 3, ai: true },
  studio: { reelsPerMonth: null, maxQuality: "4K", editor: true, publish: true, post: true, ownRooms: null, ai: true },
};

export const QUALITIES: Quality[] = ["720p", "1080p", "4K"];

export const planOf = (plan: Plan | null | undefined): PlanId => plan ?? "free";
export const limitsOf = (plan: Plan | null | undefined) => LIMITS[planOf(plan)];
export const qualityAllowed = (plan: Plan | null | undefined, q: Quality) =>
  QUALITIES.indexOf(q) <= QUALITIES.indexOf(limitsOf(plan).maxQuality);

export const PLAN_NAMES: Record<PlanId, string> = { free: "Free", studente: "Studente", pro: "Pro", studio: "Studio" };

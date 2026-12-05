"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { currentUser } from "./data";
import { getBrowserSupabase } from "./supabase/client";
import { isSupabaseConfigured } from "./supabase/env";
import type { Plan, ProfileRow } from "./supabase/types";

export type Me = {
  id: string;
  name: string;
  initials: string;
  color: string;
  /** Foto profilo (account Google), se c'è. */
  avatar: string | null;
  role: string;
  city: string;
  contacts: string;
  plan: Plan | null;
  /** Può assegnare i piani agli utenti (pagina /admin). */
  isAdmin: boolean;
  email: string;
};

export type MeStatus = "loading" | "ready" | "signed-out" | "error";

type MeContext = {
  me: Me | null;
  loading: boolean;
  status: MeStatus;
  /** Riprova a caricare il profilo. */
  reload: () => void;
  updateProfile: (p: Partial<Pick<ProfileRow, "display_name" | "role" | "city" | "contacts">>) => Promise<void>;
};

const PALETTE = ["#c0566b", "#5c6478", "#3e7f6a", "#9c5468", "#2e5bc9", "#b7791f", "#6b4fb3", "#2f8a9e"];

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Colore stabile per una persona, ricavato dal suo id. */
export function colorOf(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

export const planLabel = (plan: Plan | null) =>
  plan === "pro"
    ? "Piano Pro"
    : plan === "studio"
      ? "Piano Studio"
      : plan === "studente"
        ? "Piano Studente"
        : "Piano Free";

const demoMe: Me = {
  id: "demo",
  name: currentUser.name,
  initials: currentUser.initials,
  color: "#c0566b",
  avatar: null,
  role: currentUser.role,
  city: "Milano",
  contacts: "giulia@esempio.it · @giuliarinaldi.video",
  plan: "pro",
  isAdmin: false,
  email: "giulia@esempio.it",
};

function toMe(row: ProfileRow, email: string): Me {
  const name = row.display_name || email.split("@")[0];
  return {
    id: row.id,
    name,
    initials: initialsOf(name),
    color: colorOf(row.id),
    avatar: row.avatar_url,
    role: row.role,
    city: row.city,
    contacts: row.contacts,
    plan: row.plan,
    isAdmin: !!row.is_admin,
    email,
  };
}

const Ctx = createContext<MeContext | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(isSupabaseConfigured ? null : demoMe);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  /** Stato del caricamento: serve a distinguere "non hai fatto l'accesso" da "rete lenta o assente". */
  const [status, setStatus] = useState<MeStatus>(isSupabaseConfigured ? "loading" : "ready");
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let cancelled = false;
    let retry: number | undefined;
    const load = async (tries = 0) => {
      try {
        // La sessione salvata sul dispositivo (rinnovata se scaduta); se manca si chiede al server.
        const { data: s } = await supabase.auth.getSession();
        let user = s.session?.user ?? null;
        if (!user) user = (await supabase.auth.getUser()).data.user;
        if (cancelled) return;
        if (!user) {
          setMe(null);
          setStatus("signed-out");
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
        if (cancelled) return;
        if (error || !data) throw error ?? new Error("Profilo non trovato");
        setMe(toMe(data, user.email ?? ""));
        setStatus("ready");
        setLoading(false);
      } catch {
        if (cancelled) return;
        // Rete instabile (tipico sul telefono): si riprova da soli qualche volta.
        if (tries < 4) {
          retry = window.setTimeout(() => void load(tries + 1), 800 * 2 ** tries);
          return;
        }
        setStatus("error");
        setLoading(false);
      }
    };
    void load();

    // Accesso, rinnovo della sessione o uscita in un'altra scheda: si aggiorna il profilo.
    // (Le chiamate a Supabase vanno fatte fuori dalla callback, altrimenti possono bloccarsi.)
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED") window.setTimeout(() => void load(), 0);
      if (event === "SIGNED_OUT") {
        setMe(null);
        setStatus("signed-out");
      }
    });
    // Tornando sull'app dopo un problema di rete si riprova.
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [attempt]);

  const updateProfile = useCallback<MeContext["updateProfile"]>(
    async (patch) => {
      const supabase = getBrowserSupabase();
      if (!me) return;
      if (!supabase) {
        setMe({ ...me, ...mapPatch(patch, me) });
        return;
      }
      const { data, error } = await supabase.from("profiles").update(patch).eq("id", me.id).select().single();
      if (error) throw error;
      setMe(toMe(data, me.email));
    },
    [me],
  );

  const value = useMemo(
    () => ({ me, loading, status, reload, updateProfile }),
    [me, loading, status, reload, updateProfile],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function mapPatch(patch: Parameters<MeContext["updateProfile"]>[0], me: Me): Partial<Me> {
  const name = patch.display_name ?? me.name;
  return {
    name,
    initials: initialsOf(name),
    role: patch.role ?? me.role,
    city: patch.city ?? me.city,
    contacts: patch.contacts ?? me.contacts,
  };
}

export function useMe() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useMe va usato dentro <MeProvider>");
  return ctx;
}

/** Avatar rotondo: la foto profilo se c'è, altrimenti le iniziali. */
export function Avatar({
  name,
  initials,
  color,
  src,
  size = 38,
}: {
  name: string;
  initials?: string;
  color: string;
  src?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto esterna (Google), piccola: niente ottimizzazione.
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(src)}
        className="aspect-square max-w-none shrink-0 rounded-full object-cover"
        style={{ width: size, height: size, minWidth: size, background: color }}
      />
    );
  return (
    <span
      role="img"
      aria-label={name}
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{
        width: `${size / 16}rem`,
        height: `${size / 16}rem`,
        background: color,
        fontSize: `${(size * 0.34) / 16}rem`,
      }}
    >
      {initials ?? initialsOf(name)}
    </span>
  );
}

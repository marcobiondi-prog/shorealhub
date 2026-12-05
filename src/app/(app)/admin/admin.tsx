"use client";

import { useEffect, useState } from "react";
import { Card, PageTitle } from "@/components/ui";
import { Avatar, colorOf, initialsOf, useMe } from "@/lib/me";
import { LIMITS, PLAN_NAMES, type PlanId } from "@/lib/plans";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { AdminUserRow } from "@/lib/supabase/types";

const PLAN_IDS: PlanId[] = ["free", "studente", "pro", "studio"];

const summary = (p: PlanId) => {
  const l = LIMITS[p];
  return [
    l.reelsPerMonth === null ? "reel illimitati" : `${l.reelsPerMonth} reel/mese`,
    `max ${l.maxQuality}`,
    l.editor ? "Editor" : null,
    l.publish ? "classifica" : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

/** Elenco utenti e assegnazione dei piani. Il database rifiuta le richieste di chi non è amministratore. */
export function Admin() {
  const { me, status, reload } = useMe();
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const isAdmin = !!me?.isAdmin;
  useEffect(() => {
    const supabase = isAdmin ? getBrowserSupabase() : null;
    if (!supabase) return;
    let off = false;
    supabase.rpc("admin_list_users").then(({ data, error: e }) => {
      if (off) return;
      if (e) setError(e.message);
      else setUsers(data);
    });
    return () => {
      off = true;
    };
  }, [isAdmin]);

  const setPlan = async (u: AdminUserRow, plan: PlanId) => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setSaving(u.id);
    setError(null);
    const { error: e } = await supabase.rpc("admin_set_plan", { p_user: u.id, p_plan: plan });
    setSaving(null);
    if (e) return setError(e.message);
    setUsers((us) => us?.map((x) => (x.id === u.id ? { ...x, plan } : x)) ?? null);
    if (u.id === me?.id) reload();
  };

  if (status === "loading") return <main className="px-8 py-7 text-sm text-muted max-md:px-4">Caricamento…</main>;
  if (!isAdmin)
    return (
      <main className="px-8 py-7 max-md:px-4">
        <p className="text-sm text-muted">Questa pagina è riservata agli amministratori.</p>
      </main>
    );

  const term = query.trim().toLowerCase();
  const shown = (users ?? []).filter(
    (u) => !term || u.display_name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term),
  );
  const counts = PLAN_IDS.map((p) => ({ p, n: (users ?? []).filter((u) => u.plan === p).length }));

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow="Amministrazione" title="Piani degli utenti" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(11.25rem,1fr))] gap-3">
        {counts.map(({ p, n }) => (
          <Card key={p} className="flex flex-col gap-1 p-4">
            <span className="text-xs text-faint uppercase">{PLAN_NAMES[p]}</span>
            <span className="text-2xl font-bold">{n}</span>
            <span className="text-xs text-muted">{summary(p)}</span>
          </Card>
        ))}
      </div>
      <label className="flex max-w-sm flex-col gap-1 text-xs text-muted">
        Cerca utente
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nome o email"
          className="min-h-10 rounded-[0.625rem] border border-line-strong bg-field px-3 text-sm text-ink outline-none focus:border-accent"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {!users ? (
        <p className="text-sm text-muted">Caricamento degli utenti…</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-card">
          {shown.map((u) => {
            const name = u.display_name || u.email.split("@")[0];
            return (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={name} initials={initialsOf(name)} color={colorOf(u.id)} size={36} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[0.9375rem] font-semibold">
                    {name}
                    {u.is_admin && <span className="ml-2 text-xs font-normal text-accent-soft">amministratore</span>}
                  </span>
                  <span className="truncate text-xs text-faint">
                    {u.email} · iscritto il {new Date(u.created_at).toLocaleDateString("it-IT")}
                  </span>
                </span>
                <label className="flex items-center gap-2 text-xs text-muted">
                  Piano
                  <select
                    value={u.plan}
                    disabled={saving === u.id}
                    onChange={(e) => void setPlan(u, e.target.value as PlanId)}
                    className="min-h-10 rounded-[0.625rem] border border-line-strong bg-field px-3 text-sm text-ink outline-none focus:border-accent"
                  >
                    {PLAN_IDS.map((p) => (
                      <option key={p} value={p}>
                        {PLAN_NAMES[p]}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="px-4 py-3 text-sm text-muted">Nessun utente trovato.</li>}
        </ul>
      )}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink, PageTitle, Segmented } from "@/components/ui";
import { IconPlay, IconThumb, IconTrash } from "@/components/icons";
import { useMe } from "@/lib/me";
import { formatTime } from "@/lib/reel-store";
import { db, showcaseUrl, SHOWCASE_BUCKET } from "@/lib/supabase/community";
import type { ShowcaseRankingRow } from "@/lib/supabase/types";

const categories = ["Tutte", "Commercial", "Documentario", "Motion e 3D", "Studenti"] as const;
type Category = (typeof categories)[number];
type Period = "settimana" | "sempre";
const medals = ["#f2d27a", "#d5dbe5", "#e0a57a"];
const fmt = (n: number) => n.toLocaleString("it-IT");

export function LiveLeaderboard() {
  const params = useSearchParams();
  const router = useRouter();
  const { me } = useMe();
  const [cat, setCat] = useState<Category>("Tutte");
  const [period, setPeriod] = useState<Period>("settimana");
  const [rows, setRows] = useState<ShowcaseRankingRow[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const playing = params.get("reel");

  const load = useCallback(async () => {
    if (!me) return;
    const supabase = db();
    const [{ data, error: e }, { data: votes }] = await Promise.all([
      supabase.from("showcase_ranking").select("*"),
      supabase.from("votes").select("showcase_id").eq("user_id", me.id),
    ]);
    if (e) setError(e.message);
    setRows(data ?? []);
    setMyVotes(new Set((votes ?? []).map((v) => v.showcase_id)));
    setLoading(false);
  }, [me]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- caricamento iniziale dai dati remoti
    void load();
    const supabase = db();
    const ch = supabase
      .channel("classifica")
      .on("postgres_changes", { event: "*", schema: "public", table: "votes" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [load]);

  const score = (r: ShowcaseRankingRow) => (period === "settimana" ? r.votes_week : r.votes);
  const ranked = rows
    .filter((r) => cat === "Tutte" || r.category === cat)
    .sort((a, b) => score(b) - score(a) || b.votes - a.votes || b.created_at.localeCompare(a.created_at));
  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  const current = rows.find((r) => r.id === playing);

  const vote = async (r: ShowcaseRankingRow) => {
    if (!me || r.owner_id === me.id) return;
    const had = myVotes.has(r.id);
    const delta = had ? -1 : 1;
    setMyVotes((s) => {
      const n = new Set(s);
      if (had) n.delete(r.id);
      else n.add(r.id);
      return n;
    });
    setRows((rs) =>
      rs.map((x) => (x.id === r.id ? { ...x, votes: x.votes + delta, votes_week: x.votes_week + delta } : x)),
    );
    const q = had
      ? db().from("votes").delete().eq("showcase_id", r.id).eq("user_id", me.id)
      : db().from("votes").insert({ showcase_id: r.id });
    const { error: e } = await q;
    if (e) {
      setError(e.message);
      void load();
    }
  };

  const remove = async (r: ShowcaseRankingRow) => {
    if (!confirm(`Togliere "${r.title}" dalla classifica? I voti ricevuti andranno persi.`)) return;
    const { error: e } = await db().from("showcase").delete().eq("id", r.id);
    if (e) return setError(e.message);
    await db()
      .storage.from(SHOWCASE_BUCKET)
      .remove([r.video_path, ...(r.thumbnail_path ? [r.thumbnail_path] : [])]);
    if (playing === r.id) router.replace("/classifica");
    void load();
  };

  const open = (id: string) => router.replace(`/classifica?reel=${id}`, { scroll: false });

  const voteButton = (r: ShowcaseRankingRow) => {
    const mine = r.owner_id === me?.id;
    const voted = myVotes.has(r.id);
    return (
      <button
        type="button"
        aria-pressed={voted}
        disabled={mine}
        title={mine ? "Non puoi votare il tuo reel" : voted ? "Ritira il voto" : "Vota"}
        onClick={() => void vote(r)}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-[0.8125rem] font-semibold disabled:opacity-50 ${
          voted ? "border-accent bg-accent/20 text-white" : "border-line-strong text-accent-soft"
        }`}
      >
        <IconThumb size={14} />
        {fmt(score(r))}
        <span className="sr-only">voti</span>
      </button>
    );
  };

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle
        eyebrow={`Voti della community · ${period === "settimana" ? "ultimi 7 giorni" : "da sempre"}`}
        title="Classifica"
      >
        <Segmented<Period>
          label="Periodo"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "settimana", label: "Settimana" },
            { value: "sempre", label: "Sempre" },
          ]}
        />
        <ButtonLink href="/esporta" variant="primary">
          Pubblica il tuo reel
        </ButtonLink>
      </PageTitle>
      <Segmented<Category>
        label="Categoria"
        value={cat}
        onChange={setCat}
        className="self-start"
        options={categories.map((c) => ({ value: c, label: c }))}
      />

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {current && (
        <section
          aria-label="Reel in riproduzione"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4"
        >
          <video
            key={current.id}
            src={showcaseUrl(current.video_path)}
            poster={showcaseUrl(current.thumbnail_path)}
            controls
            autoPlay
            playsInline
            className="max-h-[70vh] w-full rounded-xl bg-black"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-lg font-semibold">{current.title}</span>
              <span className="text-sm text-faint">
                {current.author_name}
                {current.author_role && ` · ${current.author_role}`} · {current.category} ·{" "}
                {formatTime(Math.round(current.duration_seconds))}
              </span>
            </div>
            <div className="flex gap-2">
              {voteButton(current)}
              <Button variant="ghost" onClick={() => router.replace("/classifica", { scroll: false })}>
                Chiudi
              </Button>
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <p className="text-muted">Caricamento…</p>
      ) : ranked.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-card p-8">
          <h2 className="text-lg font-semibold">Ancora nessun reel {cat !== "Tutte" && `in ${cat}`}</h2>
          <p className="text-muted">
            Esporta il tuo reel e pubblicalo dalla pagina Esporta: comparirà qui e la community potrà votarlo.
          </p>
          <ButtonLink href="/esporta" variant="primary">
            Vai a Esporta
          </ButtonLink>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
          {podium.map((p, i) => (
            <article
              key={p.id}
              className={`overflow-hidden rounded-xl border bg-card ${i === 0 ? "border-[#f2d27a]/50" : "border-line"} ${
                p.owner_id === me?.id ? "ring-1 ring-accent/50" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => open(p.id)}
                aria-label={`Riproduci ${p.title}`}
                className="relative block h-36 w-full bg-[#1c1214] bg-cover bg-center"
                style={{ backgroundImage: p.thumbnail_path ? `url(${showcaseUrl(p.thumbnail_path)})` : undefined }}
              >
                <span
                  className="absolute top-3.5 left-3.5 flex size-9 items-center justify-center rounded-full text-[0.9375rem] font-extrabold text-[#14161b]"
                  style={{ background: medals[i] }}
                >
                  {i + 1}
                </span>
                <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs font-semibold">
                  <IconPlay size={10} /> {formatTime(Math.round(p.duration_seconds))}
                </span>
              </button>
              <div className="flex items-center justify-between gap-2.5 px-4 py-3.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[0.9375rem] font-semibold">{p.author_name}</span>
                  <span className="truncate text-xs text-faint">
                    {p.title} · {p.category}
                  </span>
                </div>
                {voteButton(p)}
              </div>
            </article>
          ))}
        </div>
      )}

      {rest.length > 0 && (
        <section aria-label="Resto della classifica" className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full min-w-[38.75rem] text-sm">
            <thead>
              <tr className="text-left text-xs tracking-[0.06em] text-faint uppercase">
                <th scope="col" className="px-4.5 py-3.5 font-semibold">
                  #
                </th>
                <th scope="col" className="px-2.5 py-3.5 font-semibold">
                  Autore
                </th>
                <th scope="col" className="px-2.5 py-3.5 font-semibold">
                  Reel
                </th>
                <th scope="col" className="px-2.5 py-3.5 font-semibold">
                  Categoria
                </th>
                <th scope="col" className="px-4.5 py-3.5 text-right font-semibold">
                  Voti
                </th>
              </tr>
            </thead>
            <tbody>
              {rest.map((r, i) => (
                <tr key={r.id} className={`border-t border-line ${r.owner_id === me?.id ? "bg-accent/10" : ""}`}>
                  <td className="px-4.5 py-3.5 font-bold text-muted">{i + 4}</td>
                  <td className="px-2.5 py-3.5 font-semibold">{r.author_name}</td>
                  <td className="px-2.5 py-3.5">
                    <button
                      type="button"
                      onClick={() => open(r.id)}
                      className="text-ink-soft underline-offset-2 hover:underline"
                    >
                      {r.title}
                    </button>
                  </td>
                  <td className="px-2.5 py-3.5 text-faint">{r.category}</td>
                  <td className="px-4.5 py-3.5 text-right">{voteButton(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {rows.some((r) => r.owner_id === me?.id) && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">I tuoi reel pubblicati</h2>
          {rows
            .filter((r) => r.owner_id === me?.id)
            .map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-2.5 text-sm"
              >
                <span className="truncate">
                  {r.title} · {r.category} · {fmt(r.votes)} voti
                </span>
                <span className="flex gap-2">
                  <Link href={`/discussioni?canale=feedback-showreel`} className="text-accent-soft underline">
                    Chiedi un parere
                  </Link>
                  <button
                    type="button"
                    onClick={() => void remove(r)}
                    aria-label={`Togli ${r.title}`}
                    className="text-faint hover:text-danger"
                  >
                    <IconTrash size={15} />
                  </button>
                </span>
              </div>
            ))}
        </section>
      )}
    </main>
  );
}

"use client";

import { useState } from "react";
import { PageTitle, Segmented } from "@/components/ui";
import { currentUser, leaderboard, thumb } from "@/lib/data";

const categories = ["Tutte", "Commercial", "Documentario", "Studenti"] as const;
type Category = (typeof categories)[number];
const medals = ["#f2d27a", "#d5dbe5", "#e0a57a"];

const fmt = (n: number) => n.toLocaleString("it-IT");

export function DemoLeaderboard() {
  const [cat, setCat] = useState<Category>("Tutte");
  const rows = leaderboard.filter((r) => cat === "Tutte" || r.category === cat);
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow={`Voti della community · categoria ${cat.toLowerCase()}`} title="Classifica">
        <Segmented<Category>
          label="Categoria"
          value={cat}
          onChange={setCat}
          options={categories.map((c) => ({ value: c, label: c }))}
        />
      </PageTitle>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
        {podium.map((p, i) => (
          <article
            key={p.name}
            className={`overflow-hidden rounded-xl border bg-card ${i === 0 ? "border-[#f2d27a]/50" : "border-line"}`}
          >
            <div className="relative h-32" style={{ background: thumb(p) }}>
              <span
                className="absolute top-3.5 left-3.5 flex size-9 items-center justify-center rounded-full text-[0.9375rem] font-extrabold text-[#14161b]"
                style={{ background: medals[i] }}
              >
                {i + 1}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2.5 px-4 py-3.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[0.9375rem] font-semibold">{p.name}</span>
                <span className="text-xs text-faint">{p.title}</span>
              </div>
              <span className="text-sm font-bold text-accent-soft">{fmt(p.votes)} voti</span>
            </div>
          </article>
        ))}
      </div>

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
                  Trend
                </th>
                <th scope="col" className="px-4.5 py-3.5 text-right font-semibold">
                  Voti
                </th>
              </tr>
            </thead>
            <tbody>
              {rest.map((r, i) => (
                <tr
                  key={r.name}
                  className={`border-t border-line ${r.name === currentUser.name ? "bg-accent/10" : ""}`}
                >
                  <td className="px-4.5 py-3.5 font-bold text-muted">{i + 4}</td>
                  <td className="px-2.5 py-3.5 font-semibold">{r.name}</td>
                  <td className="px-2.5 py-3.5 text-ink-soft">{r.title}</td>
                  <td
                    className={`px-2.5 py-3.5 font-semibold ${
                      r.trend.startsWith("+") ? "text-success" : r.trend === "=" ? "text-muted" : "text-[#f5b2a6]"
                    }`}
                  >
                    {r.trend}
                  </td>
                  <td className="px-4.5 py-3.5 text-right font-semibold tabular-nums">{fmt(r.votes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

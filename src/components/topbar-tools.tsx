"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar, useMe } from "@/lib/me";
import { useReel } from "@/lib/reel-store";
import { IconSearch } from "./icons";
import { navItems } from "./sidebar";

type Result = { label: string; hint: string; href: string };

const CHANNELS = ["generale", "feedback-showreel", "modellazione-3d", "motion-design", "opportunità-lavoro"];

/** Ricerca (pagine, clip, canali) e avatar dell'utente nella barra in alto. */
export function TopbarTools() {
  const router = useRouter();
  const { me } = useMe();
  const { allClips } = useReel();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Una pagina (es. il montaggio, dove Ctrl+K divide la clip) può riservarsi la scorciatoia.
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo<Result[]>(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const all: Result[] = [
      ...navItems.map((i) => ({
        label: i.label,
        hint: "Pagina",
        href: i.href,
      })),
      ...allClips.map((c) => ({
        label: c.name,
        hint: `Clip · punteggio ${c.score}`,
        href: "/generatore",
      })),
      ...CHANNELS.map((c) => ({
        label: `#${c}`,
        hint: "Canale",
        href: `/discussioni?canale=${encodeURIComponent(c)}`,
      })),
    ];
    return all.filter((r) => r.label.toLowerCase().includes(term)).slice(0, 8);
  }, [q, allClips]);

  const go = (r: Result) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(r.href);
  };

  return (
    <div className="flex items-center gap-3.5 max-md:w-full">
      <div className="relative max-md:flex-1">
        <label className="flex min-h-10 w-[18.75rem] items-center gap-2.5 rounded-[0.625rem] border border-line-strong bg-field pr-2 pl-3.5 max-md:w-full">
          <IconSearch size={16} className="text-faint" />
          <span className="sr-only">Cerca</span>
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={open && results.length > 0}
            aria-controls="risultati-ricerca"
            aria-autocomplete="list"
            value={q}
            placeholder="Cerca pagine, clip, canali…"
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && results[active]) {
                go(results[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
                input.current?.blur();
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
          />
          <kbd className="rounded-[0.3125rem] border border-white/20 px-1.5 py-0.5 font-sans text-[0.6875rem] text-faint max-sm:hidden">
            Ctrl K
          </kbd>
        </label>
        {open && q.trim() && (
          <ul
            id="risultati-ricerca"
            role="listbox"
            className="absolute top-12 right-0 left-0 z-30 overflow-hidden rounded-xl border border-line-strong bg-raised py-1 shadow-2xl"
          >
            {results.length === 0 && <li className="px-3.5 py-2.5 text-sm text-faint">Nessun risultato</li>}
            {results.map((r, i) => (
              <li
                key={r.hint + r.label}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(r);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-sm ${
                  i === active ? "bg-white/10" : ""
                }`}
              >
                <span className="truncate font-medium">{r.label}</span>
                <span className="shrink-0 text-xs text-faint">{r.hint}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Sul telefono il profilo è nel menu ☰. */}
      <Link href="/profilo" aria-label="Il tuo profilo" className="max-md:hidden">
        {me ? (
          <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} />
        ) : (
          <span className="block size-[2.375rem] rounded-full bg-white/10" />
        )}
      </Link>
    </div>
  );
}

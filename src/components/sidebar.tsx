"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Avatar, planLabel, useMe } from "@/lib/me";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  IconArrowRight,
  IconBars,
  IconCard,
  IconClose,
  IconMenu,
  IconSearch,
  IconChat,
  IconGrid,
  IconMonitor,
  IconPanel,
  IconPlay,
  IconScissors,
  IconSparkle,
  IconTrophy,
  IconUpload,
  IconUser,
} from "./icons";

type Item = {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  badge?: string;
};

const groups: { label?: string; items: Item[] }[] = [
  { items: [{ href: "/", label: "Panoramica", icon: IconGrid }] },
  {
    label: "Crea",
    items: [
      { href: "/generatore", label: "Generatore", icon: IconSparkle },
      { href: "/editor", label: "Editor", icon: IconScissors },
      { href: "/esporta", label: "Esporta", icon: IconUpload },
    ],
  },
  {
    label: "Community",
    items: [
      { href: "/classifica", label: "Classifica", icon: IconTrophy },
      { href: "/discussioni", label: "Discussioni", icon: IconChat },
      { href: "/coworking", label: "Coworking", icon: IconMonitor },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/profilo", label: "Profilo", icon: IconUser },
      { href: "/abbonamento", label: "Abbonamento", icon: IconCard },
    ],
  },
];

/** Voci di navigazione, usate anche dalla ricerca. */
export const navItems = groups.flatMap((g) => g.items);

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { me } = useMe();

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/") || (href === "/generatore" && pathname === "/player");

  return (
    <nav
      aria-label="Navigazione principale"
      className={`bg-nav sticky top-0 flex h-screen shrink-0 flex-col gap-1 px-3.5 pt-5 pb-4 text-nav-text transition-[width] max-md:hidden ${
        collapsed ? "w-[72px]" : "w-[232px]"
      }`}
    >
      <div className={`flex items-center gap-2 px-1 pb-5 ${collapsed ? "flex-col" : "justify-between"}`}>
        <Link href="/" className="flex items-center gap-3 text-white" aria-label="Reelhub, panoramica">
          <span className="flex size-[34px] items-center justify-center rounded-[9px] bg-[#f4f6fa] text-navy-900">
            <IconPlay size={14} />
          </span>
          {!collapsed && <span className="text-lg font-bold tracking-tight">Reelhub</span>}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Espandi menu" : "Comprimi menu"}
          aria-expanded={!collapsed}
          className="flex size-8 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-[#c9d5ec] hover:bg-white/10"
        >
          <IconPanel size={16} />
        </button>
      </div>

      {groups.map((g, gi) => (
        <div key={gi} className="flex flex-col gap-1">
          {g.label &&
            (collapsed ? (
              <div className="h-3.5" />
            ) : (
              <span className="px-3 pt-4 pb-2 text-xs tracking-[0.08em] text-nav-muted uppercase">{g.label}</span>
            ))}
          {g.items.map((it) => {
            const active = isActive(it.href);
            const Icon = it.icon;
            return (
              <Link
                key={it.href}
                href={it.href}
                title={collapsed ? it.label : undefined}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[9px] border-l-[3px] px-3 text-[15px] font-medium ${
                  active ? "border-accent-soft bg-white/[0.13] text-white" : "border-transparent hover:bg-white/[0.06]"
                }`}
              >
                <Icon size={19} />
                {!collapsed && (
                  <>
                    <span className="flex-1">{it.label}</span>
                    {it.badge && <span className="text-xs text-nav-muted">{it.badge}</span>}
                  </>
                )}
                {collapsed && <span className="sr-only">{it.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}

      <Link href="/profilo" className="mt-auto flex items-center gap-3 border-t border-white/12 px-1.5 pt-4">
        {me ? (
          <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} />
        ) : (
          <span className="size-[38px] shrink-0 rounded-full bg-white/10" />
        )}
        {!collapsed && me && (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-semibold text-white">{me.name}</span>
            <span className="truncate text-xs text-[#b4c1da]">
              {[me.role, planLabel(me.plan)].filter(Boolean).join(" · ")}
            </span>
          </span>
        )}
      </Link>
      {isSupabaseConfigured && !collapsed && (
        <form action="/auth/signout" method="post" className="px-1.5 pt-2">
          <button type="submit" className="min-h-9 text-[13px] text-nav-muted hover:text-white">
            Esci
          </button>
        </form>
      )}
    </nav>
  );
}

/** Sezioni del menu per lo smartphone, con icona propria e collegamenti extra sotto la griglia. */
type Section = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  items: Item[];
  extra?: { href: string; label: string }[];
};

const sections: Section[] = [
  { id: "panoramica", label: "Panoramica", icon: IconGrid, items: [groups[0].items[0]] },
  {
    id: "crea",
    label: "Crea",
    icon: IconSparkle,
    items: groups[1].items,
    extra: [{ href: "/player", label: "Guarda il tuo reel" }],
  },
  {
    id: "community",
    label: "Community",
    icon: IconChat,
    items: groups[2].items,
    extra: [
      { href: "/discussioni?canale=feedback-showreel", label: "Chiedi un parere in #feedback-showreel" },
      { href: "/coworking?stanza=generale", label: "Apri la lavagna generale" },
    ],
  },
  { id: "account", label: "Account", icon: IconUser, items: groups[3].items },
];

/**
 * Menu per lo smartphone: barra in alto con ☰. Il menu a tutto schermo mostra le sezioni; toccandone una,
 * a sinistra resta la colonna delle sezioni e a destra compaiono le sue voci come icone grandi.
 */
export function MobileNav() {
  const pathname = usePathname();
  const { me } = useMe();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const [openedAt, setOpenedAt] = useState(pathname);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // Cambiando pagina il menu si chiude.
  if (open && openedAt !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const btn = opener.current;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      btn?.focus();
    };
  }, [open]);

  // Il focus va sul primo comando del livello mostrato.
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [open, section]);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/") || (href === "/generatore" && pathname === "/player");
  const current = navItems.find((i) => isActive(i.href));
  const sectionOf = (id: string) => sections.find((x) => x.id === id);
  const active = section ? sectionOf(section) : undefined;
  const close = () => setOpen(false);

  const openSection = (x: Section) => {
    // Una sezione con una sola voce (Panoramica) porta direttamente alla pagina.
    if (x.items.length === 1 && !x.extra) return;
    setSection(x.id);
  };

  return (
    <>
      <header className="bg-nav sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 px-3 pt-[env(safe-area-inset-top)] text-white md:hidden">
        <button
          ref={opener}
          type="button"
          onClick={() => {
            setOpenedAt(pathname);
            setSection(null);
            setOpen(true);
          }}
          aria-label="Apri il menu"
          aria-expanded={open}
          aria-controls="menu-mobile"
          className="flex size-11 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <IconMenu size={24} />
        </button>
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="Reelhub, panoramica">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#f4f6fa] text-navy-900">
            <IconPlay size={12} />
          </span>
          <span className="truncate text-[17px] font-bold tracking-tight">
            Reelhub
            {current && current.href !== "/" && <span className="font-medium text-nav-muted"> · {current.label}</span>}
          </span>
        </Link>
      </header>

      {open && (
        <div
          ref={panel}
          id="menu-mobile"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="bg-nav fixed inset-0 z-[100] flex flex-col text-nav-text md:hidden"
        >
          {/* Barra superiore: chiudi, cerca, logo, profilo */}
          <div className="flex h-16 shrink-0 items-center gap-1 border-b border-white/12 px-2 pt-[env(safe-area-inset-top)] text-white">
            <button
              type="button"
              data-autofocus={section ? undefined : true}
              onClick={close}
              aria-label="Chiudi il menu"
              className="flex size-12 items-center justify-center rounded-lg hover:bg-white/10"
            >
              <IconClose size={24} />
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                window.setTimeout(() => document.querySelector<HTMLInputElement>('input[type="search"]')?.focus(), 50);
              }}
              aria-label="Cerca"
              className="flex size-12 items-center justify-center rounded-lg hover:bg-white/10"
            >
              <IconSearch size={22} />
            </button>
            <Link href="/" onClick={close} aria-label="Reelhub, panoramica" className="mx-auto flex items-center gap-2">
              <span className="flex size-[34px] items-center justify-center rounded-[9px] bg-[#f4f6fa] text-navy-900">
                <IconPlay size={14} />
              </span>
              <span className="text-lg font-bold tracking-tight">Reelhub</span>
            </Link>
            <Link
              href="/profilo"
              onClick={close}
              aria-label="Il tuo profilo"
              className="flex size-12 items-center justify-center"
            >
              {me ? (
                <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} size={34} />
              ) : (
                <span className="size-[34px] rounded-full bg-white/10" />
              )}
            </Link>
          </div>

          {!active ? (
            /* Primo livello: elenco delle sezioni */
            <nav aria-label="Sezioni" className="flex flex-1 flex-col overflow-y-auto py-4">
              {sections.map((x) => {
                const Icon = x.icon;
                const direct = x.items.length === 1 && !x.extra;
                const cls = "flex min-h-16 items-center gap-5 px-6 text-[19px] font-medium hover:bg-white/[0.06]";
                const inner = (
                  <>
                    <span className="flex w-9 justify-center text-nav-muted">
                      <Icon size={26} />
                    </span>
                    <span className="flex-1">{x.label}</span>
                    <span className="text-nav-muted">
                      <IconArrowRight size={20} />
                    </span>
                  </>
                );
                return direct ? (
                  <Link
                    key={x.id}
                    href={x.items[0].href}
                    onClick={close}
                    aria-current={isActive(x.items[0].href) ? "page" : undefined}
                    className={cls}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button key={x.id} type="button" onClick={() => openSection(x)} className={`${cls} text-left`}>
                    {inner}
                  </button>
                );
              })}
              {isSupabaseConfigured && (
                <form action="/auth/signout" method="post" className="mt-auto px-6 pt-6">
                  <button type="submit" className="min-h-11 text-[15px] text-nav-muted hover:text-white">
                    Esci
                  </button>
                </form>
              )}
            </nav>
          ) : (
            /* Secondo livello: colonna delle sezioni + voci della sezione */
            <div className="flex min-h-0 flex-1">
              <nav
                aria-label="Sezioni"
                className="flex w-[76px] shrink-0 flex-col overflow-y-auto border-r border-white/12 bg-black/15 py-4"
              >
                {sections.map((x) => {
                  const Icon = x.icon;
                  const on = x.id === active.id;
                  const direct = x.items.length === 1 && !x.extra;
                  const cls = `flex h-16 items-center justify-center border-l-[3px] ${on ? "border-accent-soft bg-white/[0.13] text-white" : "border-transparent text-nav-muted hover:bg-white/[0.06]"}`;
                  return direct ? (
                    <Link key={x.id} href={x.items[0].href} onClick={close} aria-label={x.label} className={cls}>
                      <Icon size={26} />
                    </Link>
                  ) : (
                    <button
                      key={x.id}
                      type="button"
                      aria-label={x.label}
                      aria-pressed={on}
                      onClick={() => openSection(x)}
                      className={cls}
                    >
                      <Icon size={26} />
                    </button>
                  );
                })}
              </nav>
              <section aria-label={active.label} className="flex min-w-0 flex-1 flex-col overflow-y-auto px-5 py-4">
                <button
                  type="button"
                  data-autofocus
                  onClick={() => setSection(null)}
                  aria-label={`${active.label}: torna all'elenco delle sezioni`}
                  className="flex min-h-12 items-center gap-4 text-[17px] text-nav-muted"
                >
                  <IconBars size={24} />
                  {active.label}
                </button>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 py-4">
                  {active.items.map((it) => {
                    const Icon = it.icon;
                    const on = isActive(it.href);
                    return (
                      <Link
                        key={it.href}
                        href={it.href}
                        onClick={close}
                        aria-current={on ? "page" : undefined}
                        className={`flex flex-col items-center gap-3 rounded-2xl px-2 py-5 text-center text-[16px] font-medium ${
                          on ? "bg-white/[0.13] text-white" : "hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="text-white">
                          <Icon size={48} />
                        </span>
                        {it.label}
                      </Link>
                    );
                  })}
                </div>
                {(active.extra || active.id === "account") && (
                  <div className="flex flex-col border-t border-white/12 pt-3">
                    {active.extra?.map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={close}
                        className="flex min-h-12 items-center text-[16px]"
                      >
                        {l.label}
                      </Link>
                    ))}
                    {active.id === "account" && isSupabaseConfigured && (
                      <form action="/auth/signout" method="post">
                        <button type="submit" className="flex min-h-12 items-center text-[16px]">
                          Esci
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </>
  );
}

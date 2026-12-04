"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Avatar, planLabel, useMe } from "@/lib/me";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  IconCard,
  IconClose,
  IconMenu,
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

/**
 * Menu per lo smartphone: barra in alto con il pulsante ☰ che apre un pannello laterale con tutte le voci,
 * il profilo e "Esci".
 */
export function MobileNav() {
  const pathname = usePathname();
  const { me } = useMe();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // Cambiando pagina il menu si chiude.
  if (open && openedAt !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    const btn = opener.current;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      btn?.focus();
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/") || (href === "/generatore" && pathname === "/player");
  const current = navItems.find((i) => isActive(i.href));

  return (
    <>
      <header className="bg-nav sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 px-3 pt-[env(safe-area-inset-top)] text-white md:hidden">
        <button
          ref={opener}
          type="button"
          onClick={() => {
            setOpenedAt(pathname);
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
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Chiudi il menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/55"
          />
          <div
            ref={panel}
            id="menu-mobile"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="bg-nav text-nav-text absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col gap-1 overflow-y-auto px-3.5 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl"
          >
            <div className="flex items-center justify-between px-1 pb-3">
              <span className="flex items-center gap-3 text-white">
                <span className="flex size-[34px] items-center justify-center rounded-[9px] bg-[#f4f6fa] text-navy-900">
                  <IconPlay size={14} />
                </span>
                <span className="text-lg font-bold tracking-tight">Reelhub</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Chiudi il menu"
                className="flex size-11 items-center justify-center rounded-lg text-[#c9d5ec] hover:bg-white/10"
              >
                <IconClose size={22} />
              </button>
            </div>

            {groups.map((g, gi) => (
              <div key={gi} className="flex flex-col gap-1">
                {g.label && (
                  <span className="px-3 pt-3 pb-1.5 text-xs tracking-[0.08em] text-nav-muted uppercase">{g.label}</span>
                )}
                {g.items.map((it) => {
                  const active = isActive(it.href);
                  const Icon = it.icon;
                  return (
                    <Link
                      key={it.href}
                      href={it.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center gap-3 rounded-[9px] border-l-[3px] px-3 text-[16px] font-medium ${
                        active
                          ? "border-accent-soft bg-white/[0.13] text-white"
                          : "border-transparent hover:bg-white/[0.06]"
                      }`}
                    >
                      <Icon size={20} />
                      {it.label}
                    </Link>
                  );
                })}
              </div>
            ))}

            <Link
              href="/profilo"
              onClick={() => setOpen(false)}
              className="mt-auto flex items-center gap-3 border-t border-white/12 px-1.5 pt-4"
            >
              {me ? (
                <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} />
              ) : (
                <span className="size-[38px] shrink-0 rounded-full bg-white/10" />
              )}
              {me && (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-semibold text-white">{me.name}</span>
                  <span className="truncate text-xs text-[#b4c1da]">
                    {[me.role, planLabel(me.plan)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              )}
            </Link>
            {isSupabaseConfigured && (
              <form action="/auth/signout" method="post" className="px-1.5 pt-2">
                <button type="submit" className="min-h-11 text-[15px] text-nav-muted hover:text-white">
                  Esci
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { InstallApp } from "@/components/pwa";
import { StorageMeter } from "@/components/storage-meter";
import { LogoMark } from "@/components/logo";
import { Avatar, planLabel, useMe } from "@/lib/me";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  IconArrowRight,
  IconBars,
  IconDownload,
  IconLogout,
  IconCard,
  IconClose,
  IconMenu,
  IconChat,
  IconGrid,
  IconHistory,
  IconMonitor,
  IconPanel,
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
      { href: "/cronologia", label: "Cronologia", icon: IconHistory },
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
        collapsed ? "w-[4.5rem]" : "w-[14.5rem]"
      }`}
    >
      <div className={`flex items-center gap-2 px-1 pb-5 ${collapsed ? "flex-col" : "justify-between"}`}>
        <Link href="/" className="flex items-center gap-3 text-white" aria-label="Reelhub, panoramica">
          <span className="flex size-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-[#f4f6fa] text-navy-900">
            <LogoMark size={1.875} />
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
              <span className="px-3 pt-3 pb-1.5 text-[0.625rem] tracking-[0.08em] text-nav-muted uppercase">
                {g.label}
              </span>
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
                className={`flex min-h-[2.375rem] items-center gap-3 rounded-[0.5625rem] border-l-[0.1875rem] px-3 text-[0.8125rem] font-medium ${
                  active ? "border-accent-soft bg-white/[0.13] text-white" : "border-transparent hover:bg-white/[0.06]"
                }`}
              >
                <Icon size={17} />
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

      {!collapsed && <StorageMeter variant="nav" className="mt-auto mb-3 px-1.5" />}
      <Link
        href="/profilo"
        className={`${collapsed ? "mt-auto" : ""} flex items-center gap-3 border-t border-white/12 px-1.5 pt-4`}
      >
        {me ? (
          <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} />
        ) : (
          <span className="size-[2.375rem] shrink-0 rounded-full bg-white/10" />
        )}
        {!collapsed && me && (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[0.9375rem] font-semibold text-white">{me.name}</span>
            <span className="truncate text-xs text-[#b4c1da]">
              {[me.role, planLabel(me.plan)].filter(Boolean).join(" · ")}
            </span>
          </span>
        )}
      </Link>
      {!collapsed && (
        <InstallApp className="mx-1.5 mt-2 flex min-h-9 items-center gap-2 text-[0.8125rem] text-nav-muted hover:text-white">
          <IconDownload size={16} /> Installa l&apos;app
        </InstallApp>
      )}
      {isSupabaseConfigured && !collapsed && (
        <form action="/auth/signout" method="post" className="px-1.5 pt-2">
          <button type="submit" className="min-h-9 text-[0.8125rem] text-nav-muted hover:text-white">
            Esci
          </button>
        </form>
      )}
    </nav>
  );
}

/** Sezioni del menu per lo smartphone, ognuna con la sua icona. */
type Section = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  items: Item[];
};

const sections: Section[] = [
  { id: "panoramica", label: "Panoramica", icon: IconGrid, items: [groups[0].items[0]] },
  { id: "crea", label: "Crea", icon: IconSparkle, items: groups[1].items },
  { id: "community", label: "Community", icon: IconChat, items: groups[2].items },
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
  /** Animazioni di chiusura: del pannello intero e del sottomenu. */
  const [closing, setClosing] = useState(false);
  const [subClosing, setSubClosing] = useState(false);
  /** Chiusura in corso: prima rientra il sottomenu, poi il menu. */
  const [exiting, setExiting] = useState(false);
  /** L'elenco si anima solo all'apertura del menu, non quando si torna indietro dal sottomenu. */
  const [listShown, setListShown] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const closeRef = useRef(() => {});
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // Cambiando pagina il menu si chiude.
  if (open && openedAt !== pathname && !closing && !exiting) setClosing(true);

  // Fine dell'animazione di chiusura: il pannello si toglie.
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setExiting(false);
      setSubClosing(false);
    }, 220);
    return () => window.clearTimeout(t);
  }, [closing]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const btn = opener.current;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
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
  /** Chiude il menu: se è aperto un sottomenu, rientra prima lui e poi il menu. */
  const close = () => {
    if (closing || exiting) return;
    setExiting(true);
    window.clearTimeout(timer.current);
    if (section) {
      setSubClosing(true);
      timer.current = window.setTimeout(() => setClosing(true), 200);
    } else setClosing(true);
  };

  const openSection = (x: Section) => {
    // Una sezione con una sola voce (Panoramica) porta direttamente alla pagina.
    if (x.items.length === 1) return;
    window.clearTimeout(timer.current);
    setSubClosing(false);
    setListShown(true);
    setSection(x.id);
  };

  useEffect(() => {
    closeRef.current = close;
  });

  /** Chiude il sottomenu (torna all'elenco delle sezioni) con l'animazione di uscita. */
  const closeSection = () => {
    if (subClosing) return;
    setSubClosing(true);
    timer.current = window.setTimeout(() => {
      setSection(null);
      setSubClosing(false);
    }, 210);
  };

  /** Foto profilo con il badge del piano: porta al Profilo. */
  const profile = (cls: string) => (
    <Link
      href="/profilo"
      onClick={close}
      aria-label={me ? `Il tuo profilo, ${planLabel(me.plan)}` : "Il tuo profilo"}
      className={`flex items-center justify-end gap-2 pr-1 ${cls}`}
    >
      {me && (
        <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[0.6875rem] font-semibold tracking-wide text-nav-text uppercase">
          {planLabel(me.plan).replace(/^Piano /, "")}
        </span>
      )}
      {me ? (
        <Avatar name={me.name} initials={me.initials} color={me.color} src={me.avatar} size={36} />
      ) : (
        <span className="size-9 rounded-full bg-white/10" />
      )}
    </Link>
  );

  return (
    <>
      <header
        data-mobile-header
        className="bg-nav sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 px-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-[radial-gradient(ellipse_at_top,rgb(0_0_0/0.55),transparent_70%)] after:content-[''] pt-[env(safe-area-inset-top)] text-white md:hidden"
      >
        <button
          ref={opener}
          type="button"
          onClick={() => {
            setOpenedAt(pathname);
            setSection(null);
            setSubClosing(false);
            setClosing(false);
            setExiting(false);
            setListShown(false);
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
          <span className="flex size-[1.875rem] shrink-0 items-center justify-center rounded-[0.5rem] bg-[#f4f6fa] text-navy-900">
            <LogoMark size={1.625} />
          </span>
          <span className="truncate text-[1.0625rem] font-bold tracking-tight">
            Reelhub
            {current && current.href !== "/" && <span className="font-medium text-nav-muted"> · {current.label}</span>}
          </span>
        </Link>
      </header>

      {open &&
        createPortal(
          <div
            ref={panel}
            id="menu-mobile"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className={`bg-nav fixed inset-0 z-[1000] flex h-[100dvh] flex-col overflow-hidden text-nav-text md:hidden ${
              closing ? "menu-out" : "menu-in"
            }`}
          >
            {/* Barra superiore (solo nell'elenco): chiudi, logo, profilo */}
            {!active && (
              <div className="flex h-16 shrink-0 items-center gap-1 border-b border-white/12 px-2 pt-[env(safe-area-inset-top)] text-white">
                <div className="flex w-[6.25rem]">
                  <button
                    type="button"
                    data-autofocus={section ? undefined : true}
                    onClick={close}
                    aria-label="Chiudi il menu"
                    className="flex size-12 items-center justify-center rounded-lg hover:bg-white/10"
                  >
                    <IconClose size={24} />
                  </button>
                </div>
                <Link
                  href="/"
                  onClick={close}
                  aria-label="Reelhub, panoramica"
                  className="mx-auto flex items-center gap-2"
                >
                  <span className="flex size-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-[#f4f6fa] text-navy-900">
                    <LogoMark size={1.875} />
                  </span>
                  <span className="text-lg font-bold tracking-tight">Reelhub</span>
                </Link>
                {profile("min-w-[6.25rem]")}
              </div>
            )}

            {!active ? (
              /* Primo livello: elenco delle sezioni */
              <nav
                aria-label="Sezioni"
                className={`${listShown ? "" : "menu-list-in"} flex min-h-0 flex-1 flex-col overflow-y-auto py-3`}
              >
                {sections.map((x) => {
                  const Icon = x.icon;
                  const direct = x.items.length === 1;
                  const cls = "flex min-h-13 items-center gap-4 px-6 text-[1rem] font-medium hover:bg-white/[0.06]";
                  const inner = (
                    <>
                      <span className="flex w-7 justify-center text-nav-muted">
                        <Icon size={24} />
                      </span>
                      <span className="flex-1">{x.label}</span>
                      <span className="text-nav-muted">
                        <IconArrowRight size={17} />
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
                <InstallApp className="flex min-h-13 w-full items-center gap-4 px-6 text-left text-[1rem] font-medium text-white hover:bg-white/[0.06]">
                  <span className="flex w-7 justify-center text-nav-muted">
                    <IconDownload size={24} />
                  </span>
                  Installa l&apos;app
                </InstallApp>
                <StorageMeter variant="nav" className="mx-6 mt-auto pt-5" />
                {isSupabaseConfigured && (
                  <form action="/auth/signout" method="post" className="pt-2">
                    <button
                      type="submit"
                      className="flex min-h-13 w-full items-center gap-4 px-6 text-left text-[1rem] font-medium text-nav-muted hover:bg-white/[0.06] hover:text-white"
                    >
                      <span className="flex w-7 justify-center">
                        <IconLogout size={24} />
                      </span>
                      Esci
                    </button>
                  </form>
                )}
              </nav>
            ) : (
              /* Secondo livello: colonna delle sezioni + voci della sezione */
              <div className="flex min-h-0 flex-1">
                {/* Toccare la colonna (fuori dalle icone) o la sezione aperta chiude il sottomenu. */}
                <nav
                  aria-label="Sezioni"
                  onClick={(e) => e.target === e.currentTarget && closeSection()}
                  className="menu-rail-in flex w-16 shrink-0 flex-col overflow-y-auto border-r border-white/12 bg-black/15 pt-[env(safe-area-inset-top)] pb-4"
                >
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Chiudi il menu"
                    className="mb-2 flex h-16 shrink-0 items-center justify-center text-white hover:bg-white/[0.06]"
                  >
                    <IconClose size={24} />
                  </button>
                  {sections.map((x) => {
                    const Icon = x.icon;
                    const on = x.id === active.id;
                    const direct = x.items.length === 1;
                    const cls = `flex h-13 items-center justify-center border-l-[0.1875rem] ${on ? "border-accent-soft bg-white/[0.13] text-white" : "border-transparent text-nav-muted hover:bg-white/[0.06]"}`;
                    return direct ? (
                      <Link key={x.id} href={x.items[0].href} onClick={close} aria-label={x.label} className={cls}>
                        <Icon size={25} />
                      </Link>
                    ) : (
                      <button
                        key={x.id}
                        type="button"
                        aria-label={x.label}
                        aria-pressed={on}
                        onClick={() => (on ? closeSection() : openSection(x))}
                        className={cls}
                      >
                        <Icon size={25} />
                      </button>
                    );
                  })}
                  {isSupabaseConfigured && (
                    <form action="/auth/signout" method="post" className="mt-auto pt-4">
                      <button
                        type="submit"
                        className="flex h-14 w-full flex-col items-center justify-center gap-0.5 border-l-[0.1875rem] border-transparent text-[0.6875rem] text-nav-muted hover:bg-white/[0.06] hover:text-white"
                      >
                        <IconLogout size={22} />
                        Esci
                      </button>
                    </form>
                  )}
                </nav>
                <section
                  key={active.id}
                  aria-label={active.label}
                  className={`${subClosing ? "menu-sub-out" : "menu-sub-in"} bg-nav relative z-10 flex min-w-0 shadow-[-8px_0_24px_rgb(0_0_0/0.65)] flex-1 flex-col overflow-y-auto px-5 pt-[env(safe-area-inset-top)] pb-4`}
                >
                  <div className="flex h-16 shrink-0 items-center gap-2">
                    <button
                      type="button"
                      data-autofocus
                      onClick={closeSection}
                      aria-label={`${active.label}: torna all'elenco delle sezioni`}
                      className="flex min-h-11 flex-1 items-center gap-3 text-[0.9375rem] text-nav-muted"
                    >
                      <IconBars size={18} />
                      {active.label}
                    </button>
                    {profile("")}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 py-3">
                    {active.items.map((it, i) => {
                      const Icon = it.icon;
                      const on = isActive(it.href);
                      return (
                        <Link
                          key={it.href}
                          href={it.href}
                          onClick={close}
                          aria-current={on ? "page" : undefined}
                          style={{ animationDelay: `${60 + i * 45}ms` }}
                          className={`menu-item-in flex flex-col items-center gap-2 rounded-xl px-1 py-3.5 text-center text-[0.8125rem] font-medium ${
                            on ? "bg-white/[0.13] text-white" : "hover:bg-white/[0.06]"
                          }`}
                        >
                          <span className="text-white">
                            <Icon size={36} />
                          </span>
                          {it.label}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

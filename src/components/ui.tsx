import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { currentUser } from "@/lib/data";
import { IconSearch } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white border border-accent-strong hover:brightness-110",
  secondary: "bg-raised text-ink border border-line-strong hover:bg-[#44464c]",
  ghost: "bg-transparent text-ink border border-line-strong hover:bg-white/5",
  danger: "bg-transparent text-[#f5b2a6] border border-[#f29a8a]/40 hover:bg-[#f29a8a]/10",
};

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition disabled:opacity-50";

export function Button({
  variant = "secondary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}

export function ButtonLink({
  variant = "secondary",
  className = "",
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-xl border border-line bg-card ${className}`}>{children}</div>;
}

/** Gruppo di pulsanti a scelta singola. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex gap-1 rounded-[10px] bg-white/5 p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-9 flex-1 rounded-lg px-3.5 text-[13px] font-medium whitespace-nowrap ${
              on ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Topbar({ crumb }: { crumb: string }) {
  return (
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-line bg-bar px-7 py-3 max-md:px-4">
      <nav aria-label="Percorso" className="text-base text-faint">
        Workspace <span aria-hidden="true">/</span> <span className="font-semibold text-ink">{crumb}</span>
      </nav>
      <div className="flex items-center gap-3.5">
        <label className="flex min-h-10 w-[300px] items-center gap-2.5 rounded-[10px] border border-line-strong bg-field pr-2 pl-3.5 max-sm:w-44">
          <IconSearch size={16} className="text-faint" />
          <span className="sr-only">Cerca</span>
          <input
            type="search"
            placeholder="Cerca progetti, artisti…"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
          />
          <kbd className="rounded-[5px] border border-white/20 px-1.5 py-0.5 font-sans text-[11px] text-faint max-sm:hidden">
            Ctrl K
          </kbd>
        </label>
        <span
          className="flex size-[38px] items-center justify-center rounded-full bg-[#c0566b] text-[13px] font-bold text-white"
          aria-label={currentUser.name}
        >
          {currentUser.initials}
        </span>
      </div>
    </header>
  );
}

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow && <span className="text-[13px] text-faint">{eyebrow}</span>}
        <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </div>
  );
}

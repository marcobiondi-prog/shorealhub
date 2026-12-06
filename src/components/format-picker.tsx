"use client";

import { FORMATS } from "@/lib/reel-format";
import type { AspectId } from "@/lib/export";

/** Scelta del formato del reel (vale per Editor, Player ed Esporta). `compact`: una riga bassa. */
export function FormatPicker({
  value,
  onChange,
  compact = false,
  className = "",
}: {
  value: AspectId;
  onChange: (f: AspectId) => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Formato" className={`grid grid-cols-4 gap-2 max-md:gap-1.5 ${className}`}>
      {FORMATS.map((f) => {
        const on = f.id === value;
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${f.label} · ${f.hint}`}
            onClick={() => onChange(f.id)}
            className={`flex items-center justify-center rounded-xl border-2 px-1 ${
              compact ? "min-h-9 flex-row gap-1.5 py-1" : "min-h-[4.5rem] flex-col gap-1.5 py-2 max-md:min-h-[3.875rem]"
            } ${on ? "border-accent bg-accent/15" : "border-transparent bg-card hover:bg-white/5"}`}
          >
            <span
              aria-hidden
              className={`rounded-[0.25rem] border-2 ${on ? "border-accent-soft bg-accent/30" : "border-line-strong"}`}
              style={{ width: f.w / (compact ? 3 : 2), height: f.h / (compact ? 3 : 2) }}
            />
            {!compact && <span className="text-[0.75rem] leading-tight font-semibold">{f.label}</span>}
            <span className={compact ? "text-[0.75rem] font-semibold" : "text-[0.6562rem] leading-none text-faint"}>
              {f.id}
            </span>
          </button>
        );
      })}
    </div>
  );
}

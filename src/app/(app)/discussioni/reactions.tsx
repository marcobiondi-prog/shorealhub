"use client";

import { IconSmile } from "@/components/icons";
import { QUICK_REACTIONS } from "@/lib/chat-extras";

export type ReactionCount = { emoji: string; count: number; mine: boolean };

/** Reazioni sotto un messaggio, con il pulsante per aggiungerne una e il pannello delle emoji rapide. */
export function ReactionsRow({
  reactions,
  pickerOpen,
  onToggle,
  onPicker,
  children,
}: {
  reactions: ReactionCount[];
  pickerOpen: boolean;
  onToggle: (emoji: string) => void;
  onPicker: () => void;
  /** Altri pulsanti (Rispondi, Elimina) da mostrare sul telefono. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 empty:hidden">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            aria-pressed={r.mine}
            aria-label={`${r.emoji} ${r.count}${r.mine ? ", anche tu" : ""}`}
            onClick={() => onToggle(r.emoji)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[1rem] ${
              r.mine ? "border-accent bg-accent/20" : "border-line-strong bg-white/[0.03]"
            }`}
          >
            {r.emoji} <span className="text-[0.875rem] text-muted">{r.count}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label="Aggiungi una reazione"
          aria-expanded={pickerOpen}
          onClick={onPicker}
          className={`h-9 items-center gap-0.5 rounded-full border border-line-strong px-2.5 text-muted [@media(hover:none)]:inline-flex ${
            reactions.length || pickerOpen ? "inline-flex" : "hidden"
          } ${pickerOpen ? "bg-white/10 text-ink" : ""}`}
        >
          <IconSmile size={18} />
          <span className="text-[0.9375rem] leading-none">+</span>
        </button>
        {children}
      </div>
      {pickerOpen && (
        // Il pannello si apre sotto il messaggio: lo si porta in vista se finisce sotto il bordo.
        <div ref={(el) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" })}>
          <QuickReactions onPick={onToggle} big />
        </div>
      )}
    </div>
  );
}

export function QuickReactions({ onPick, big = false }: { onPick: (emoji: string) => void; big?: boolean }) {
  return (
    <div
      role="group"
      aria-label="Reazioni rapide"
      className={`flex w-fit items-center gap-0.5 ${big ? "rounded-full border border-line-strong bg-raised p-1 shadow-lg" : ""}`}
    >
      {QUICK_REACTIONS.map((e) => (
        <button
          key={e}
          type="button"
          aria-label={`Reagisci con ${e}`}
          onClick={() => onPick(e)}
          className={`flex items-center justify-center rounded-full hover:bg-white/10 ${big ? "size-11 text-[1.5rem]" : "size-8 text-[1.0625rem]"}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

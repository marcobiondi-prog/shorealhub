"use client";

import { useEffect, useState } from "react";
import { IconArrowLeft, IconHangup, IconMic, IconMicOff, IconVolume, IconVolumeOff } from "@/components/icons";
import { formatTime } from "@/lib/reel-store";

export type RoomPerson = { id: string; name: string; initials: string; color: string; muted: boolean };

/** Da quanto tempo si è nella stanza, aggiornato ogni secondo. */
function useElapsed(since: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
}

/** Schermata della stanza vocale: a tutto schermo sul telefono, finestra centrale su PC. */
export function VoiceRoomScreen({
  name,
  people,
  meId,
  speaking,
  muted,
  deafened,
  since,
  onMute,
  onDeafen,
  onLeave,
  onClose,
}: {
  name: string;
  people: RoomPerson[];
  meId: string | null;
  speaking: Record<string, boolean>;
  muted: boolean;
  deafened: boolean;
  since: number | null;
  onMute: () => void;
  onDeafen: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const elapsed = useElapsed(since);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const big = people.length <= 4;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center md:bg-black/50 md:p-6 md:backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Stanza vocale ${name}`}
        className="flex h-full w-full flex-col bg-[radial-gradient(ellipse_at_50%_0%,rgb(46_91_201/0.35),transparent_60%)] bg-canvas md:h-[40rem] md:max-w-[35rem] md:rounded-3xl md:border md:border-line-strong md:shadow-2xl"
      >
        <header className="flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-3">
          <button
            type="button"
            aria-label="Torna alla chat (resti nella stanza)"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-xl hover:bg-white/10"
          >
            <IconArrowLeft size={22} />
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="truncate text-[1.125rem] font-bold">{name}</h2>
            <span className="flex items-center gap-1.5 text-[0.8125rem] text-faint">
              <span className="size-2 animate-pulse rounded-full bg-success" aria-hidden="true" />
              In stanza da {formatTime(elapsed)} · {people.length} {people.length === 1 ? "persona" : "persone"}
            </span>
          </div>
        </header>

        <ul className="flex flex-1 flex-wrap content-center justify-center gap-x-4 gap-y-7 overflow-y-auto px-6 py-4">
          {people.map((p) => {
            const talking = !p.muted && !!speaking[p.id];
            const size = big ? 104 : 76;
            return (
              <li key={p.id} className={`flex flex-col items-center gap-2.5 ${big ? "w-[42%]" : "w-[28%]"}`}>
                <span className="relative">
                  {talking && (
                    <span
                      aria-hidden="true"
                      className="absolute -inset-2.5 animate-pulse rounded-full border-[0.1875rem] border-accent-soft/50"
                    />
                  )}
                  <span
                    className={`flex items-center justify-center rounded-full font-bold text-white transition-shadow ${
                      talking ? "shadow-[0_0_0_0.25rem_var(--color-accent-soft)]" : "shadow-[0_0_0_0.25rem_transparent]"
                    }`}
                    style={{
                      width: `${size / 16}rem`,
                      height: `${size / 16}rem`,
                      background: p.color,
                      fontSize: `${size / 48}rem`,
                    }}
                  >
                    {p.initials}
                  </span>
                  {p.muted && (
                    <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border-2 border-canvas bg-raised text-muted">
                      <IconMicOff size={16} />
                      <span className="sr-only">microfono spento</span>
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-center text-[0.9375rem] font-semibold">
                  {p.id === meId ? `${p.name} (tu)` : p.name}
                </span>
                {talking && <span className="-mt-1.5 text-[0.75rem] text-accent-soft">sta parlando</span>}
              </li>
            );
          })}
        </ul>

        <footer className="flex items-center justify-center gap-5 px-6 pt-4 pb-[max(env(safe-area-inset-bottom),1.75rem)]">
          <RoundButton
            label={muted ? "Riattiva il microfono" : "Silenzia il microfono"}
            caption={muted ? "Muto" : "Microfono"}
            active={muted}
            onClick={onMute}
          >
            {muted ? <IconMicOff size={26} /> : <IconMic size={26} />}
          </RoundButton>
          <RoundButton
            label={deafened ? "Riattiva l'audio degli altri" : "Spegni l'audio degli altri"}
            caption={deafened ? "Audio spento" : "Altoparlante"}
            active={deafened}
            onClick={onDeafen}
          >
            {deafened ? <IconVolumeOff size={26} /> : <IconVolume size={26} />}
          </RoundButton>
          <RoundButton label="Esci dalla stanza" caption="Esci" danger onClick={onLeave}>
            <IconHangup size={28} />
          </RoundButton>
        </footer>
      </div>
    </div>
  );
}

function RoundButton({
  label,
  caption,
  active = false,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  caption: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <span className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-label={label}
        aria-pressed={danger ? undefined : active}
        onClick={onClick}
        className={`flex size-16 items-center justify-center rounded-full transition-colors ${
          danger
            ? "bg-accent-strong text-white hover:bg-accent-strong/85"
            : active
              ? "bg-white text-navy-900"
              : "bg-white/10 text-ink hover:bg-white/15"
        }`}
      >
        {children}
      </button>
      <span className="text-[0.75rem] text-muted">{caption}</span>
    </span>
  );
}

/** Barra che resta visibile mentre si è in una stanza e si guarda la chat. */
export function VoiceRoomBar({
  name,
  count,
  muted,
  anyoneTalking,
  onOpen,
  onMute,
  onLeave,
}: {
  name: string;
  count: number;
  muted: boolean;
  anyoneTalking: boolean;
  onOpen: () => void;
  onMute: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-accent/30 bg-accent/15 px-3 py-2">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-white">
          <IconVolume size={18} />
          {anyoneTalking && (
            <span
              aria-hidden="true"
              className="absolute -inset-1 animate-pulse rounded-[0.875rem] border-2 border-accent-soft/60"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[0.875rem] font-semibold">{name}</span>
          <span className="truncate text-[0.75rem] text-faint">
            {count} {count === 1 ? "persona" : "persone"} · tocca per aprire
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={muted ? "Riattiva il microfono" : "Silenzia il microfono"}
        aria-pressed={muted}
        onClick={onMute}
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
          muted ? "bg-white text-navy-900" : "bg-white/10 hover:bg-white/15"
        }`}
      >
        {muted ? <IconMicOff size={20} /> : <IconMic size={20} />}
      </button>
      <button
        type="button"
        aria-label="Esci dalla stanza"
        onClick={onLeave}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-white hover:bg-accent-strong/85"
      >
        <IconHangup size={22} />
      </button>
    </div>
  );
}

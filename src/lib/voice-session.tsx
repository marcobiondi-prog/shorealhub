"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { VoiceRoomBar, VoiceRoomScreen, type RoomPerson } from "@/components/voice-room";
import { colorOf, initialsOf, useMe } from "./me";
import { isSupabaseConfigured } from "./supabase/env";
import { useVoiceRooms } from "./voice";

/**
 * La stanza vocale vive a livello di app: si resta dentro anche cambiando pagina (Editor, Coworking…).
 * Qui c'è anche la barra che la ricorda in cima a ogni pagina e i controlli per la schermata di blocco.
 */

export const VOICE_ROOMS = [
  { id: "review-live", name: "Review live" },
  { id: "lounge", name: "Lounge" },
];

type Room = (typeof VOICE_ROOMS)[number];

export type VoiceSession = {
  /** Chi c'è in ogni stanza (anche se non ci sei tu). */
  membersOf: (room: string) => RoomPerson[];
  /** La stanza in cui sei, se sei in una. */
  room: Room | null;
  people: RoomPerson[];
  meId: string | null;
  speaking: Record<string, boolean>;
  muted: boolean;
  deafened: boolean;
  since: number | null;
  error: string | null;
  isOpen: boolean;
  /** Entra nella stanza (se non ci sei già) e apre la schermata. */
  open: (room: string) => void;
  show: () => void;
  hide: () => void;
  leave: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
};

const Ctx = createContext<VoiceSession | null>(null);

export function useVoiceSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useVoiceSession va usato dentro <VoiceSessionProvider>");
  return ctx;
}

export function VoiceSessionProvider({ children }: { children: ReactNode }) {
  return isSupabaseConfigured ? <LiveVoice>{children}</LiveVoice> : <DemoVoice>{children}</DemoVoice>;
}

const ROOM_IDS = VOICE_ROOMS.map((r) => r.id);

function LiveVoice({ children }: { children: ReactNode }) {
  const { me } = useMe();
  const voice = useVoiceRooms(ROOM_IDS, me);
  const [isOpen, setOpen] = useState(false);
  const { members, joined, muted, join, leave, toggleMute } = voice;

  const membersOf = useCallback(
    (id: string) =>
      (members[id] ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        initials: initialsOf(p.name),
        color: colorOf(p.id),
        muted: p.id === me?.id && joined === id ? muted : p.muted,
      })),
    [members, me, joined, muted],
  );

  const doLeave = useCallback(() => {
    setOpen(false);
    void leave();
  }, [leave]);
  const doMute = useCallback(() => void toggleMute(), [toggleMute]);

  const room = VOICE_ROOMS.find((r) => r.id === joined) ?? null;
  const value = useMemo<VoiceSession>(
    () => ({
      membersOf,
      room,
      people: room ? membersOf(room.id) : [],
      meId: me?.id ?? null,
      speaking: voice.speaking,
      muted,
      deafened: voice.deafened,
      since: voice.since,
      error: voice.error,
      isOpen: isOpen && !!room,
      open: (id) => {
        if (joined !== id) void join(id);
        setOpen(true);
      },
      show: () => setOpen(true),
      hide: () => setOpen(false),
      leave: doLeave,
      toggleMute: doMute,
      toggleDeafen: voice.toggleDeafen,
    }),
    [
      membersOf,
      room,
      me,
      voice.speaking,
      muted,
      voice.deafened,
      voice.since,
      voice.error,
      isOpen,
      joined,
      join,
      doLeave,
      doMute,
      voice.toggleDeafen,
    ],
  );
  return <Shell value={value}>{children}</Shell>;
}

/** Persone finte delle stanze nella demo: [iniziali, colore, nome]. */
export const DEMO_ROOM_PEOPLE: Record<string, [string, string, string][]> = {
  "review-live": [
    ["ML", "#9c5468", "Marco Leone"],
    ["AB", "#3e7f6a", "Anna Bassi"],
    ["LM", "#8c7448", "Luca Moretti"],
  ],
  lounge: [
    ["CM", "#b5543f", "Chiara Monti"],
    ["PM", "#2f6b45", "Paolo Marini"],
    ["GR", "#5c6478", "Giulia Rossi"],
    ["SB", "#3e6f8a", "Studio Bluehour"],
  ],
};

const nowMs = () => Date.now();

/** Nella demo la stanza è simulata: nessun microfono, chi parla cambia ogni tanto. */
function DemoVoice({ children }: { children: ReactNode }) {
  const { me } = useMe();
  const [joined, setJoined] = useState<string | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const [talker, setTalker] = useState(0);
  useEffect(() => {
    if (!joined) return;
    const t = setInterval(() => setTalker((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, [joined]);

  const membersOf = useCallback(
    (id: string): RoomPerson[] => [
      ...(joined === id && me ? [{ id: "me", name: me.name, initials: me.initials, color: "#2e5bc9", muted }] : []),
      ...(DEMO_ROOM_PEOPLE[id] ?? []).map(([initials, color, name], k) => ({
        id: initials,
        name,
        initials,
        color,
        muted: k === 1,
      })),
    ],
    [joined, me, muted],
  );

  const doLeave = useCallback(() => {
    setOpen(false);
    setJoined(null);
    setSince(null);
  }, []);
  const doMute = useCallback(() => setMuted((m) => !m), []);

  const room = VOICE_ROOMS.find((r) => r.id === joined) ?? null;
  const people = useMemo(() => (room ? membersOf(room.id) : []), [room, membersOf]);
  const talkers = people.filter((p) => p.id !== "me" && !p.muted);
  const speakingId = talkers.length ? talkers[talker % talkers.length].id : null;

  const value = useMemo<VoiceSession>(
    () => ({
      membersOf,
      room,
      people,
      meId: "me",
      speaking: speakingId ? { [speakingId]: true } : {},
      muted,
      deafened,
      since,
      error: null,
      isOpen: isOpen && !!room,
      open: (id) => {
        if (joined !== id) {
          setJoined(id);
          setMuted(false);
          setSince(nowMs());
        }
        setOpen(true);
      },
      show: () => setOpen(true),
      hide: () => setOpen(false),
      leave: doLeave,
      toggleMute: doMute,
      toggleDeafen: () => setDeafened((d) => !d),
    }),
    [membersOf, room, people, speakingId, muted, deafened, since, isOpen, joined, doLeave, doMute],
  );
  return <Shell value={value}>{children}</Shell>;
}

/** Schermata della stanza (sopra a tutto) e controlli di sistema (schermata di blocco, cuffie). */
function Shell({ value, children }: { value: VoiceSession; children: ReactNode }) {
  useMediaSession(value);
  const v = value;
  return (
    <Ctx.Provider value={value}>
      {children}
      {v.room && v.isOpen && (
        <VoiceRoomScreen
          name={v.room.name}
          people={v.people}
          meId={v.meId}
          speaking={v.speaking}
          muted={v.muted}
          deafened={v.deafened}
          since={v.since}
          onMute={v.toggleMute}
          onDeafen={v.toggleDeafen}
          onLeave={v.leave}
          onClose={v.hide}
        />
      )}
    </Ctx.Provider>
  );
}

/**
 * Media Session: sul telefono la stanza compare nella tendina e nella schermata di blocco,
 * con i pulsanti per silenziare e uscire. Aiuta anche il browser a non sospendere la chiamata.
 */
function useMediaSession(v: VoiceSession) {
  const name = v.room?.name ?? null;
  const { muted, toggleMute, leave } = v;
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    if (!name) {
      ms.metadata = null;
      ms.playbackState = "none";
      return;
    }
    ms.metadata = new MediaMetadata({
      title: name,
      artist: muted ? "Stanza vocale · microfono spento" : "Stanza vocale",
      album: "Reelhub",
      artwork: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
    ms.playbackState = "playing";
    const set = (action: string, handler: (() => void) | null) => {
      try {
        ms.setActionHandler(action as MediaSessionAction, handler);
      } catch {
        // Azione non supportata da questo browser.
      }
    };
    set("togglemicrophone", toggleMute);
    set("hangup", leave);
    set("stop", leave);
    // Pausa/Play dalla tendina: spegne o riaccende il microfono.
    set("pause", toggleMute);
    set("play", toggleMute);
    try {
      (ms as MediaSession & { setMicrophoneActive?: (on: boolean) => void }).setMicrophoneActive?.(!muted);
    } catch {
      // Non supportato.
    }
    return () => {
      for (const a of ["togglemicrophone", "hangup", "stop", "pause", "play"]) set(a, null);
    };
  }, [name, muted, toggleMute, leave]);
}

/** Barra della stanza in cima alle pagine (Discussioni ha già la sua). */
export function VoiceDock() {
  const v = useVoiceSession();
  const path = usePathname();
  if (!v.room || path.startsWith("/discussioni")) return null;
  return (
    <div className="sticky top-14 z-20 bg-canvas md:top-0">
      <VoiceRoomBar
        name={v.room.name}
        count={v.people.length}
        muted={v.muted}
        anyoneTalking={v.people.some((p) => !p.muted && v.speaking[p.id])}
        onOpen={v.show}
        onMute={v.toggleMute}
        onLeave={v.leave}
      />
    </div>
  );
}

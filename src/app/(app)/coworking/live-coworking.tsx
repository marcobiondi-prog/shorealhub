"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Button, PageTitle } from "@/components/ui";
import { IconCursor, IconNote, IconText, IconTrash } from "@/components/icons";
import { Avatar, colorOf, initialsOf, useMe } from "@/lib/me";
import { db, loadPeople, personOf } from "@/lib/supabase/community";
import type { NoteRow } from "@/lib/supabase/types";

const tools = [
  { id: "select", label: "Seleziona e sposta", icon: IconCursor },
  { id: "note", label: "Nota adesiva", icon: IconNote },
  { id: "text", label: "Testo libero", icon: IconText },
] as const;
type Tool = (typeof tools)[number]["id"];

const NOTE_COLORS = ["#f2d27a", "#a9d8f5", "#c9f0d3", "#f5c2d0"];
/** Le note "testo" hanno lo stesso colore della lavagna e niente sfondo. */
const TEXT_COLOR = "#1a1d23";

type Peer = { id: string; name: string; x?: number; y?: number };

export function LiveCoworking() {
  const params = useSearchParams();
  const router = useRouter();
  const { me } = useMe();
  const room = params.get("stanza") ?? "generale";
  const [rooms, setRooms] = useState<string[]>(["generale"]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [, setPeopleVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const lastCursor = useRef(0);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = board.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const patchLocal = (id: string, patch: Partial<NoteRow>) =>
    setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)));

  const save = useCallback((id: string, patch: Partial<Pick<NoteRow, "body" | "color" | "x" | "y">>, delay = 0) => {
    const timers = saveTimers.current;
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(async () => {
        timers.delete(id);
        const { error: e } = await db().from("notes").update(patch).eq("id", id);
        if (e) setError(e.message);
      }, delay),
    );
  }, []);

  // Elenco delle lavagne esistenti.
  useEffect(() => {
    if (!me) return;
    void db()
      .from("notes")
      .select("room")
      .then(({ data }) => {
        const names = [...new Set(["generale", ...(data ?? []).map((r) => r.room)])];
        setRooms(names.sort((a, b) => (a === "generale" ? -1 : b === "generale" ? 1 : a.localeCompare(b))));
      });
  }, [me]);

  // Note della lavagna aperta, aggiornamenti in tempo reale, cursori e presenze.
  useEffect(() => {
    if (!me) return;
    const supabase = db();
    let cancelled = false;
    (async () => {
      const { data, error: e } = await supabase.from("notes").select("*").eq("room", room).order("created_at");
      if (cancelled) return;
      if (e) setError(e.message);
      await loadPeople((data ?? []).map((n) => n.author_id));
      setPeopleVersion((v) => v + 1);
      setNotes(data ?? []);
    })();

    const ch = supabase.channel(`coworking:${room}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    // Le eliminazioni arrivano senza filtro: Realtime non filtra gli eventi DELETE, che hanno solo l'id.
    ch.on("postgres_changes", { event: "DELETE", schema: "public", table: "notes" }, (p) => {
      const id = (p.old as { id: string }).id;
      setNotes((ns) => ns.filter((n) => n.id !== id));
    });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "notes", filter: `room=eq.${room}` }, (p) => {
      if (p.eventType === "DELETE") return;
      const row = p.new as NoteRow;
      // Mentre si trascina o si scrive una nota, la copia locale ha la precedenza.
      if (drag.current?.id === row.id || saveTimers.current.has(row.id)) return;
      void loadPeople([row.author_id]).then(() => setPeopleVersion((v) => v + 1));
      setNotes((ns) => (ns.some((n) => n.id === row.id) ? ns.map((n) => (n.id === row.id ? row : n)) : [...ns, row]));
    })
      .on("broadcast", { event: "cursor" }, ({ payload }) => {
        const p = payload as Peer;
        setPeers((ps) => ({ ...ps, [p.id]: { ...ps[p.id], ...p } }));
      })
      .on("broadcast", { event: "move" }, ({ payload }) => {
        const { id, x, y } = payload as { id: string; x: number; y: number };
        setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, x, y } : n)));
      })
      .on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<{ name: string }>();
        setPeers((ps) => {
          const next: Record<string, Peer> = {};
          for (const [id, metas] of Object.entries(state))
            next[id] = { ...ps[id], id, name: metas[0]?.name ?? "Utente" };
          return next;
        });
        void loadPeople(Object.keys(state)).then(() => setPeopleVersion((v) => v + 1));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void ch.track({ name: me.name });
      });
    channel.current = ch;
    return () => {
      cancelled = true;
      channel.current = null;
      void supabase.removeChannel(ch);
    };
  }, [room, me]);

  const broadcast = (event: string, payload: object) =>
    void channel.current?.send({ type: "broadcast", event, payload });

  const addNote = async (x: number, y: number, kind: "note" | "text") => {
    const color = kind === "text" ? TEXT_COLOR : NOTE_COLORS[notes.length % NOTE_COLORS.length];
    const { data, error: e } = await db()
      .from("notes")
      .insert({ room, body: "", color, x: Math.max(0, x - 100), y: Math.max(0, y - 30) })
      .select()
      .single();
    if (e) return setError(e.message);
    setNotes((ns) => (ns.some((n) => n.id === data.id) ? ns : [...ns, data]));
    setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[data-note="${data.id}"]`)?.focus(), 50);
  };

  const remove = async (id: string) => {
    setNotes((ns) => ns.filter((n) => n.id !== id));
    const { error: e } = await db().from("notes").delete().eq("id", id);
    if (e) setError(e.message);
  };

  const others = Object.values(peers).filter((p) => p.id !== me?.id);

  return (
    <main className="flex flex-1 flex-col gap-4 px-6 py-5 max-md:px-4">
      <PageTitle
        eyebrow={`Lavagna condivisa · ${Object.keys(peers).length || 1} ${Object.keys(peers).length === 1 ? "persona" : "persone"} online`}
        title={room === "generale" ? "Lavagna generale" : room}
      >
        <div className="flex items-center">
          {Object.values(peers).map((p, i) => (
            <span key={p.id} title={p.name} className={`rounded-full border-2 border-canvas ${i ? "-ml-2" : ""}`}>
              <Avatar name={p.name} color={colorOf(p.id)} src={personOf(p.id).avatar} size={34} />
            </span>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="sr-only">Lavagna</span>
          <select
            value={room}
            onChange={(e) => router.replace(`/coworking?stanza=${encodeURIComponent(e.target.value)}`)}
            className="min-h-10 rounded-[10px] border border-line-strong bg-field px-3 text-sm text-ink"
          >
            {rooms.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <Button
          onClick={() => {
            const name = prompt("Nome della nuova lavagna")?.trim().slice(0, 60);
            if (name) {
              setRooms((rs) => (rs.includes(name) ? rs : [...rs, name]));
              router.replace(`/coworking?stanza=${encodeURIComponent(name)}`);
            }
          }}
        >
          Nuova lavagna
        </Button>
        <Button
          variant="primary"
          onClick={async () => {
            await navigator.clipboard?.writeText(`${location.origin}/coworking?stanza=${encodeURIComponent(room)}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Link copiato" : "Invita"}
        </Button>
      </PageTitle>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div
        ref={board}
        className={`relative min-h-[620px] flex-1 touch-none overflow-hidden rounded-2xl border border-line bg-[#1a1d23] bg-[radial-gradient(rgb(255_255_255/0.09)_1px,transparent_1px)] bg-[size:22px_22px] ${
          tool !== "select" ? "cursor-copy" : ""
        }`}
        onPointerDown={(e) => {
          if (tool === "select" || e.target !== e.currentTarget) return;
          const { x, y } = local(e);
          void addNote(x, y, tool);
          setTool("select");
        }}
        onPointerMove={(e: PointerEvent) => {
          if (!me) return;
          const { x, y } = local(e);
          const now = e.timeStamp;
          if (now - lastCursor.current > 50) {
            lastCursor.current = now;
            broadcast("cursor", { id: me.id, name: me.name, x, y });
          }
          const d = drag.current;
          if (!d) return;
          const nx = Math.max(0, x - d.dx);
          const ny = Math.max(0, y - d.dy);
          patchLocal(d.id, { x: nx, y: ny });
          broadcast("move", { id: d.id, x: nx, y: ny });
        }}
        onPointerUp={() => {
          const d = drag.current;
          if (!d) return;
          drag.current = null;
          const n = notes.find((m) => m.id === d.id);
          if (n) save(n.id, { x: n.x, y: n.y });
        }}
      >
        <div
          role="toolbar"
          aria-label="Strumenti lavagna"
          className="absolute top-1/2 left-4 z-10 flex -translate-y-1/2 flex-col gap-1.5 rounded-xl border border-accent/20 bg-navy-900/90 p-1.5 backdrop-blur"
        >
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.label}
              title={t.label}
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
              className={`flex size-11 items-center justify-center rounded-lg ${tool === t.id ? "bg-accent/35" : "hover:bg-white/10"}`}
            >
              <t.icon size={20} />
            </button>
          ))}
        </div>

        {notes.length === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-faint">
            Lavagna vuota: scegli la nota adesiva a sinistra e clicca dove vuoi aggiungerla.
          </p>
        )}

        {notes.map((n, i) => {
          const isText = n.color === TEXT_COLOR;
          const author = personOf(n.author_id);
          return (
            <div
              key={n.id}
              className={`group absolute flex w-[210px] flex-col rounded-md ${isText ? "" : "shadow-lg"}`}
              style={{
                left: n.x,
                top: n.y,
                background: isText ? "transparent" : n.color,
                rotate: isText ? undefined : `${((n.id.charCodeAt(0) % 3) - 1) * 1.2}deg`,
              }}
            >
              <div
                className={`flex h-6 cursor-grab items-center justify-between gap-1 px-2 text-[10px] font-semibold active:cursor-grabbing ${
                  isText ? "text-faint opacity-0 group-hover:opacity-100" : "text-black/50"
                }`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  const { x, y } = local(e);
                  drag.current = { id: n.id, dx: x - n.x, dy: y - n.y };
                }}
                title="Trascina per spostare"
              >
                <span className="truncate">{author.name}</span>
                <span className="flex gap-1">
                  {!isText && (
                    <button
                      type="button"
                      aria-label="Cambia colore"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        const color = NOTE_COLORS[(NOTE_COLORS.indexOf(n.color) + 1) % NOTE_COLORS.length];
                        patchLocal(n.id, { color });
                        save(n.id, { color });
                      }}
                      className="size-3.5 rounded-full border border-black/30"
                      style={{ background: NOTE_COLORS[(NOTE_COLORS.indexOf(n.color) + 1) % NOTE_COLORS.length] }}
                    />
                  )}
                  {n.author_id === me?.id && (
                    <button
                      type="button"
                      aria-label="Elimina nota"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => void remove(n.id)}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <IconTrash size={12} />
                    </button>
                  )}
                </span>
              </div>
              <textarea
                data-note={n.id}
                aria-label={`${isText ? "Testo" : "Nota"} ${i + 1} di ${author.name}`}
                value={n.body}
                maxLength={500}
                placeholder={isText ? "Scrivi…" : "Nuova nota"}
                onChange={(e) => {
                  patchLocal(n.id, { body: e.target.value });
                  save(n.id, { body: e.target.value }, 400);
                }}
                className={`h-24 resize-none bg-transparent px-3 pb-3 text-sm leading-snug font-semibold outline-none ${
                  isText ? "text-lg text-ink placeholder:text-faint" : "text-[#1b1d22] placeholder:text-black/40"
                }`}
              />
            </div>
          );
        })}

        {others
          .filter((p) => p.x !== undefined)
          .map((p) => (
            <div
              key={p.id}
              aria-hidden="true"
              className="pointer-events-none absolute z-20 flex items-start gap-1 transition-[left,top] duration-75"
              style={{ left: p.x, top: p.y }}
            >
              <IconCursor size={16} className="text-white" />
              <span
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
                style={{ background: colorOf(p.id) }}
              >
                {p.name || initialsOf(p.name)}
              </span>
            </div>
          ))}

        <p className="absolute right-4 bottom-3 text-xs text-faint">
          Le modifiche si salvano da sole e le vedono tutti · trascina una nota dalla sua intestazione
        </p>
      </div>
    </main>
  );
}

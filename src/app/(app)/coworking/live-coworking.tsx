"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Button, PageTitle } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IconCursor, IconFilm, IconNote, IconText, IconTrash } from "@/components/icons";
import { ZoomControls } from "@/components/zoom-controls";
import { useBoardZoom } from "@/lib/board-zoom";
import { Avatar, colorOf, initialsOf, useMe } from "@/lib/me";
import { limitsOf } from "@/lib/plans";
import { db, loadPeople, personOf } from "@/lib/supabase/community";
import type { NoteRow } from "@/lib/supabase/types";
import {
  SCENE_H,
  SCENE_W,
  SceneCard,
  SceneLinks,
  parseScene,
  sceneBody,
  sceneFrame,
  sceneNumbers,
  type Scene,
} from "./storyboard";

const tools = [
  { id: "select", label: "Seleziona e sposta", icon: IconCursor },
  { id: "note", label: "Nota adesiva", icon: IconNote },
  { id: "text", label: "Testo libero", icon: IconText },
  { id: "scene", label: "Scena di storyboard", icon: IconFilm },
] as const;
type Tool = (typeof tools)[number]["id"];

const NOTE_COLORS = ["#f2d27a", "#a9d8f5", "#c9f0d3", "#f5c2d0"];
/** Le note "testo" hanno lo stesso colore della lavagna e niente sfondo. */
const TEXT_COLOR = "#1a1d23";

type Peer = { id: string; name: string; x?: number; y?: number };

/**
 * La lavagna ha la stessa misura su ogni dispositivo: le note restano nello stesso punto sul computer e sul
 * telefono (dove la lavagna si scorre con il dito).
 */
const BOARD_W = 1800;
const BOARD_H = 1100;
const NOTE_W = 210;
const isScene = (n: Pick<NoteRow, "body">) => parseScene(n.body) !== null;
const clampX = (x: number, scene = false) => Math.min(Math.max(0, x), BOARD_W - (scene ? SCENE_W : NOTE_W));
const clampY = (y: number, scene = false) => Math.min(Math.max(0, y), BOARD_H - (scene ? SCENE_H : 130));
/** Cartella delle immagini delle scene, nel bucket pubblico dei reel. */
const SCENE_FOLDER = "lavagna";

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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const { scroller, scale, sizer, content, isPinching, zoomIn, zoomOut, reset } = useBoardZoom(BOARD_W, BOARD_H);
  const channel = useRef<RealtimeChannel | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const lastCursor = useRef(0);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = board.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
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
    const load = async () => {
      const { data, error: e } = await supabase.from("notes").select("*").eq("room", room).order("created_at");
      if (cancelled) return;
      if (e) return setError(e.message);
      setError(null);
      // Le note che si stanno spostando o scrivendo qui mantengono la versione locale.
      setNotes((cur) =>
        (data ?? []).map((row) =>
          drag.current?.id === row.id || saveTimers.current.has(row.id)
            ? (cur.find((n) => n.id === row.id) ?? row)
            : row,
        ),
      );
      // I nomi degli autori arrivano subito dopo, senza far aspettare le note.
      void loadPeople((data ?? []).map((n) => n.author_id)).then(() => !cancelled && setPeopleVersion((v) => v + 1));
    };
    void load();
    // Telefono in secondo piano o rete persa: al ritorno si recupera quello che è cambiato nel frattempo.
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", load);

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
        if (status !== "SUBSCRIBED") return;
        void ch.track({ name: me.name });
        // Anche dopo una riconnessione automatica.
        void load();
      });
    channel.current = ch;
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", load);
      channel.current = null;
      void supabase.removeChannel(ch);
    };
  }, [room, me]);

  const broadcast = (event: string, payload: object) =>
    void channel.current?.send({ type: "broadcast", event, payload });

  const addNote = async (x: number, y: number, kind: "note" | "text" | "scene") => {
    const scene = kind === "scene";
    const color = kind === "text" ? TEXT_COLOR : NOTE_COLORS[notes.length % NOTE_COLORS.length];
    const body = scene ? sceneBody({ image: null, caption: "" }) : "";
    const { data, error: e } = await db()
      .from("notes")
      .insert({
        room,
        body,
        color,
        x: clampX(x - (scene ? SCENE_W / 2 : 100), scene),
        y: clampY(y - (scene ? 16 : 30), scene),
      })
      .select()
      .single();
    if (e) {
      setError(
        e.code === "42501"
          ? `Con il tuo piano non puoi aprire altre lavagne nuove: scrivi in una lavagna esistente oppure passa a un piano superiore (Abbonamento).`
          : e.message,
      );
      return null;
    }
    setNotes((ns) => (ns.some((n) => n.id === data.id) ? ns : [...ns, data]));
    if (!scene) setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[data-note="${data.id}"]`)?.focus(), 50);
    return data;
  };

  const remove = async (id: string) => {
    const image = parseScene(notes.find((n) => n.id === id)?.body ?? "")?.image;
    if (image) void removeSceneImage(image);
    setNotes((ns) => ns.filter((n) => n.id !== id));
    const { error: e } = await db().from("notes").delete().eq("id", id);
    if (e) setError(e.message);
  };

  // Immagini delle scene: solo i file caricati qui (nella propria cartella) si cancellano.
  const removeSceneImage = async (url: string) => {
    const marker = "/object/public/showcase/";
    const path = url.includes(marker) ? decodeURIComponent(url.split(marker)[1]) : null;
    if (me && path?.startsWith(`${me.id}/${SCENE_FOLDER}/`)) await db().storage.from("showcase").remove([path]);
  };

  const [busyScene, setBusyScene] = useState<string | null>(null);
  const setScene = (n: NoteRow, scene: Scene, delay = 0) => {
    const body = sceneBody(scene);
    patchLocal(n.id, { body });
    save(n.id, { body }, delay);
  };
  const sceneImage = async (n: NoteRow, file: File) => {
    if (!me) return;
    const current = parseScene(n.body);
    if (!current) return;
    setBusyScene(n.id);
    setError(null);
    try {
      const frame = await sceneFrame(file);
      const path = `${me.id}/${SCENE_FOLDER}/${crypto.randomUUID()}.jpg`;
      const { error: e } = await db().storage.from("showcase").upload(path, frame, { contentType: "image/jpeg" });
      if (e)
        throw new Error(
          /row-level|403|unauthorized/i.test(e.message)
            ? "Caricare fotogrammi nelle scene è dei piani Pro e Studio: puoi usare il link di un'immagine."
            : e.message,
        );
      const url = db().storage.from("showcase").getPublicUrl(path).data.publicUrl;
      if (current.image) void removeSceneImage(current.image);
      setScene(n, { ...current, image: url });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyScene(null);
    }
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const n = notes.find((m) => m.id === d.id);
    if (n) save(n.id, { x: n.x, y: n.y });
  };

  const others = Object.values(peers).filter((p) => p.id !== me?.id);
  // Chi ha aperto la lavagna (prima nota) e gli amministratori la possono eliminare; «generale» resta sempre.
  const owner = [...notes].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.author_id;
  const canDeleteRoom = room !== "generale" && !!me && (me.isAdmin || !owner || owner === me.id);
  const deleteRoom = async () => {
    const images = notes.map((n) => parseScene(n.body)?.image).filter((u): u is string => !!u);
    const { error: e } = await db().from("notes").delete().eq("room", room);
    if (e) return setError(e.message);
    const { count } = await db().from("notes").select("id", { count: "exact", head: true }).eq("room", room);
    if (count) {
      setError(
        "Ho eliminato le tue note, ma restano quelle degli altri: esegui lo script «elimina_lavagne» nel pannello SQL di Supabase per poter eliminare tutta la lavagna.",
      );
      return;
    }
    await Promise.all(images.map(removeSceneImage));
    setRooms((rs) => rs.filter((r) => r !== room));
    setNotes([]);
    router.replace("/coworking");
  };
  const scenes = sceneNumbers(notes.filter(isScene));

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
            className="min-h-10 rounded-[0.625rem] border border-line-strong bg-field px-3 text-sm text-ink"
          >
            {(rooms.includes(room) ? rooms : [...rooms, room]).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <Button
          disabled={!!me && limitsOf(me.plan).ownRooms === 0}
          title={
            !!me && limitsOf(me.plan).ownRooms === 0 ? "Con il piano Free si usano le lavagne esistenti" : undefined
          }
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
        {canDeleteRoom && (
          <Button onClick={() => setConfirmDelete(true)} title="Elimina questa lavagna con tutte le sue note">
            <IconTrash size={16} /> Elimina lavagna
          </Button>
        )}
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

      {confirmDelete && (
        <ConfirmDialog
          title={`Eliminare la lavagna «${room}»?`}
          confirmLabel="Elimina lavagna"
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await deleteRoom();
            setConfirmDelete(false);
          }}
        >
          Spariscono tutte le note e le scene, anche quelle degli altri. Non si può annullare.
        </ConfirmDialog>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="relative min-h-[38.75rem] flex-1 overflow-hidden rounded-2xl border border-line bg-[#1a1d23] max-md:h-[70vh] max-md:min-h-0">
        <div ref={scroller} className="absolute inset-0 overflow-auto overscroll-contain">
          <div style={sizer}>
            <div
              ref={board}
              data-own-drop
              onDragOver={(e) => {
                if ([...e.dataTransfer.types].includes("Files")) e.preventDefault();
              }}
              onDrop={async (e) => {
                // Un'immagine o un video trascinati sulla lavagna diventano una scena di storyboard.
                const f = e.dataTransfer.files[0];
                if (!f || !(f.type.startsWith("image/") || f.type.startsWith("video/"))) return;
                e.preventDefault();
                const { x, y } = local(e);
                const row = await addNote(x, y, "scene");
                if (row) void sceneImage(row, f);
              }}
              className={`relative bg-[radial-gradient(rgb(255_255_255/0.09)_1px,transparent_1px)] bg-[size:1.375rem_1.375rem] ${
                tool !== "select" ? "cursor-copy" : ""
              }`}
              style={content}
              onPointerDown={(e) => {
                if (tool === "select" || e.target !== e.currentTarget || isPinching()) return;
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
                if (isPinching()) return endDrag();
                const dragged = notes.find((n) => n.id === d.id);
                const scene = !!dragged && isScene(dragged);
                const nx = clampX(x - d.dx, scene);
                const ny = clampY(y - d.dy, scene);
                patchLocal(d.id, { x: nx, y: ny });
                broadcast("move", { id: d.id, x: nx, y: ny });
              }}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onLostPointerCapture={endDrag}
            >
              <SceneLinks scenes={scenes.sorted} />
              {notes.map((n, i) => {
                const scene = parseScene(n.body);
                if (scene)
                  return (
                    <SceneCard
                      key={n.id}
                      number={scenes.number.get(n.id) ?? 0}
                      author={personOf(n.author_id).name}
                      x={n.x}
                      y={n.y}
                      color={n.color}
                      scene={scene}
                      canEdit={!!me}
                      canDelete={n.author_id === me?.id}
                      busy={busyScene === n.id}
                      onHeaderDown={(e) => {
                        if (e.button !== 0) return;
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        const { x, y } = local(e);
                        drag.current = { id: n.id, dx: x - n.x, dy: y - n.y };
                      }}
                      onCaption={(caption) => setScene(n, { ...scene, caption }, 400)}
                      onImageFile={(f) => void sceneImage(n, f)}
                      onImageLink={(image) => {
                        if (scene.image && scene.image !== image) void removeSceneImage(scene.image);
                        setScene(n, { ...scene, image });
                      }}
                      onRemove={() => void remove(n.id)}
                    />
                  );
                const isText = n.color === TEXT_COLOR;
                const author = personOf(n.author_id);
                return (
                  <div
                    key={n.id}
                    className={`group absolute flex flex-col rounded-md ${isText ? "" : "shadow-lg"}`}
                    style={{
                      width: NOTE_W,
                      left: n.x,
                      top: n.y,
                      background: isText ? "transparent" : n.color,
                      rotate: isText ? undefined : `${((n.id.charCodeAt(0) % 3) - 1) * 1.2}deg`,
                    }}
                  >
                    <div
                      className={`flex h-7 cursor-grab touch-none items-center justify-between gap-1 px-2 text-[0.625rem] font-semibold active:cursor-grabbing ${
                        isText
                          ? "text-faint opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                          : "text-black/50"
                      }`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        // Con il dito, gli eventi seguono la nota anche fuori dall'intestazione.
                        e.currentTarget.setPointerCapture?.(e.pointerId);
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
                            className="p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                          >
                            <IconTrash size={14} />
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
                      className="rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white"
                      style={{ background: colorOf(p.id) }}
                    >
                      {p.name || initialsOf(p.name)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
        <ZoomControls scale={scale} zoomIn={zoomIn} zoomOut={zoomOut} reset={reset} />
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
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center pr-6 pl-24 text-center text-sm text-faint">
            Lavagna vuota: scegli a sinistra una nota adesiva, un testo o una scena di storyboard e tocca dove vuoi
            aggiungerla.
          </p>
        )}

        <p className="pointer-events-none absolute right-4 bottom-3 text-xs text-faint max-md:hidden">
          Le modifiche si salvano da sole e le vedono tutti · trascina note e scene dalla loro intestazione · le scene
          si numerano da sinistra a destra, riga per riga
        </p>
      </div>
    </main>
  );
}

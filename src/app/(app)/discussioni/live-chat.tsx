"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconArrowLeft, IconClose, IconFilm, IconPlay, IconSearch, IconTrash } from "@/components/icons";
import { PlanNotice } from "@/components/plan-notice";
import { Avatar, useMe } from "@/lib/me";
import { limitsOf } from "@/lib/plans";
import { formatTime } from "@/lib/reel-store";
import {
  REACTION_PREFIX,
  encodeMessage,
  isReaction,
  parseMessage,
  parseReaction,
  previewText,
  reactionBody,
  toJpeg,
  type Attachment,
} from "@/lib/chat-extras";
import { deleteFromDrive, isDrivePath, shareDriveFile, uploadToDrive } from "@/lib/google/drive";
import {
  SHOWCASE_BUCKET,
  dayLabel,
  db,
  formatClock,
  loadPeople,
  loadShowcase,
  personOf,
  showcaseUrl,
} from "@/lib/supabase/community";
import type { ChannelRow, MessageRow, ShowcaseRankingRow } from "@/lib/supabase/types";
import { VoiceRoomBar } from "@/components/voice-room";
import { VOICE_ROOMS, useVoiceSession } from "@/lib/voice-session";
import { VOICE_BUCKET, VOICE_PLACEHOLDER, VoiceMessage, voiceExtension, type Recording } from "./voice-message";
import { AttachmentView, PendingAttachment, type Pending } from "./attachments";
import { ComposerExtras } from "./composer-extras";
import { QuickReactions, ReactionsRow, type ReactionCount } from "./reactions";
import { SwipeToDelete } from "./swipe-to-delete";
import { DeleteChannelButton, NewChannelButton } from "./channel-admin";
import { VoiceComposer } from "./voice-composer";

const LAST_READ_KEY = "reelhub.lastRead.v1";
const PAGE = 100;

function readLastRead(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LAST_READ_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function LiveChat() {
  const params = useSearchParams();
  const router = useRouter();
  const { me } = useMe();
  const [channels, setChannels] = useState<ChannelRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [likes, setLikes] = useState<{ message_id: string; user_id: string }[]>([]);
  const [reels, setReels] = useState<Record<string, ShowcaseRankingRow>>({});
  const [myReels, setMyReels] = useState<ShowcaseRankingRow[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [members, setMembers] = useState(0);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [previews, setPreviews] = useState<Record<string, MessageRow>>({});
  const [search, setSearch] = useState<string | null>(null);
  const [channelQuery, setChannelQuery] = useState("");
  const [, setPeopleVersion] = useState(0);
  const [draft, setDraft] = useState("");
  const [attach, setAttach] = useState<ShowcaseRankingRow | null>(null);
  const [reactions, setReactions] = useState<MessageRow[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const list = useRef<HTMLDivElement>(null);

  // Sul telefono senza canale scelto si vede la lista; su PC si apre il canale predefinito.
  const chosen = params.get("canale");
  const channelId = chosen ?? "feedback-showreel";
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  // Il canale che si sta davvero leggendo (sul telefono, nessuno finché si guarda la lista).
  const activeId = chosen || wide ? channelId : null;
  const channel = channels.find((c) => c.id === channelId) ?? channels[0];
  const voice = useVoiceSession();
  const room = voice.room;
  const roomBar = room ? (
    <VoiceRoomBar
      name={room.name}
      count={voice.people.length}
      muted={voice.muted}
      anyoneTalking={voice.people.some((p) => !p.muted && voice.speaking[p.id])}
      onOpen={voice.show}
      onMute={voice.toggleMute}
      onLeave={voice.leave}
    />
  ) : null;

  const setChannel = (id: string) => {
    setSearch(null);
    const url = `/discussioni?canale=${encodeURIComponent(id)}`;
    // Sul telefono la conversazione si apre come una nuova schermata: il tasto Indietro torna alla lista.
    if (!chosen && window.matchMedia("(max-width: 767px)").matches) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  };
  const backToList = () => {
    setSearch(null);
    router.replace("/discussioni", { scroll: false });
  };
  const notePreview = (m: MessageRow) =>
    setPreviews((p) =>
      p[m.channel_id] && p[m.channel_id].created_at > m.created_at ? p : { ...p, [m.channel_id]: m },
    );

  const ensurePeople = useCallback(async (ids: string[]) => {
    await loadPeople(ids);
    setPeopleVersion((v) => v + 1);
  }, []);

  const ensureReels = useCallback(async (ids: string[]) => {
    const rows = await loadShowcase(ids);
    setReels((r) => ({ ...r, ...Object.fromEntries(rows.map((x) => [x.id, x])) }));
  }, []);

  // Canali, iscritti, reel pubblicati dall'utente, non letti.
  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = db();
        const [{ data: ch }, { count }, { data: mine }] = await Promise.all([
          supabase.from("channels").select("*").order("position"),
          supabase.from("profiles").select("id", { count: "exact", head: true }),
          supabase.from("showcase_ranking").select("*").eq("owner_id", me.id).order("created_at", { ascending: false }),
        ]);
        if (cancelled) return;
        setChannels(ch ?? []);
        setMembers(count ?? 0);
        setMyReels(mine ?? []);
        const lastRead = readLastRead();
        const counts = await Promise.all(
          (ch ?? []).map(async (c) => {
            const { count: n } = await supabase
              .from("messages")
              .select("id", { count: "exact", head: true })
              .eq("channel_id", c.id)
              .neq("author_id", me.id)
              .not("body", "like", `${REACTION_PREFIX}%`)
              .gt("created_at", lastRead[c.id] ?? "1970-01-01");
            return [c.id, n ?? 0] as const;
          }),
        );
        if (!cancelled) setUnread(Object.fromEntries(counts));
        // Ultimo messaggio di ogni canale, per l'anteprima nella lista.
        const lasts = await Promise.all(
          (ch ?? []).map(async (c) => {
            const { data: last } = await supabase
              .from("messages")
              .select("*")
              .eq("channel_id", c.id)
              .not("body", "like", `${REACTION_PREFIX}%`)
              .order("created_at", { ascending: false })
              .limit(1);
            return last?.[0];
          }),
        );
        const found = lasts.filter((x): x is MessageRow => !!x);
        await ensurePeople(found.map((m) => m.author_id));
        if (!cancelled) setPreviews(Object.fromEntries(found.map((m) => [m.channel_id, m])));
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [me, ensurePeople]);

  // Messaggi del canale aperto.
  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- si mostra il caricamento al cambio di canale
    setLoading(true);
    (async () => {
      try {
        const { data, error: e } = await db()
          .from("messages")
          .select("*")
          .eq("channel_id", channelId)
          .not("body", "like", `${REACTION_PREFIX}%`)
          .order("created_at", { ascending: false })
          .limit(PAGE);
        if (e) throw e;
        const { data: rx } = await db()
          .from("messages")
          .select("*")
          .eq("channel_id", channelId)
          .like("body", `${REACTION_PREFIX}%`)
          .order("created_at", { ascending: false })
          .limit(1000);
        const rows = (data ?? []).reverse();
        const ids = rows.map((m) => m.id);
        const { data: lk } = ids.length
          ? await db().from("message_likes").select("*").in("message_id", ids)
          : { data: [] };
        await Promise.all([
          ensurePeople(rows.map((m) => m.author_id)),
          ensureReels(rows.map((m) => m.showcase_id).filter((x): x is string => !!x)),
        ]);
        if (cancelled) return;
        setMessages(rows);
        setReactions(rx ?? []);
        setLikes(lk ?? []);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId, me, ensurePeople, ensureReels]);

  // Segna il canale come letto.
  useEffect(() => {
    if (!activeId) return;
    const lastRead = readLastRead();
    lastRead[activeId] = new Date().toISOString();
    localStorage.setItem(LAST_READ_KEY, JSON.stringify(lastRead));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- azzera il contatore del canale aperto
    setUnread((u) => ({ ...u, [activeId]: 0 }));
  }, [activeId, messages.length]);

  // Tempo reale: nuovi messaggi, eliminazioni, "mi piace", persone online.
  useEffect(() => {
    if (!me) return;
    const supabase = db();
    const ch = supabase
      .channel("discussioni")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async ({ new: row }) => {
        const m = row as MessageRow;
        if (isReaction(m.body)) {
          if (m.channel_id === channelId) setReactions((rs) => (rs.some((x) => x.id === m.id) ? rs : [...rs, m]));
          return;
        }
        void ensurePeople([m.author_id]).then(() => notePreview(m));
        if (m.channel_id !== activeId && m.author_id !== me.id)
          setUnread((u) => ({ ...u, [m.channel_id]: (u[m.channel_id] ?? 0) + 1 }));
        if (m.channel_id !== channelId) return;
        await Promise.all([ensurePeople([m.author_id]), m.showcase_id ? ensureReels([m.showcase_id]) : null]);
        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, ({ old }) => {
        const id = (old as { id: string }).id;
        setMessages((list) => list.filter((x) => x.id !== id));
        setReactions((rs) => rs.filter((x) => x.id !== id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_likes" }, ({ new: row }) => {
        const l = row as { message_id: string; user_id: string };
        setLikes((ls) => (ls.some((x) => x.message_id === l.message_id && x.user_id === l.user_id) ? ls : [...ls, l]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_likes" }, ({ old }) => {
        const l = old as { message_id: string; user_id: string };
        setLikes((ls) => ls.filter((x) => !(x.message_id === l.message_id && x.user_id === l.user_id)));
      })
      .subscribe();
    const presence = supabase.channel("online", { config: { presence: { key: me.id } } });
    presence
      .on("presence", { event: "sync" }, () => {
        const ids = Object.keys(presence.presenceState());
        void ensurePeople(ids).then(() => setOnlineIds(ids));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void presence.track({ at: Date.now() });
      });
    return () => {
      void supabase.removeChannel(ch);
      void supabase.removeChannel(presence);
    };
  }, [channelId, activeId, me, ensurePeople, ensureReels]);

  // Si scorre in fondo all'arrivo di nuovi messaggi.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length, channelId]);

  const likesBy = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const l of likes) out.set(l.message_id, [...(out.get(l.message_id) ?? []), l.user_id]);
    return out;
  }, [likes]);

  const sharedReels = useMemo(
    () =>
      [...new Set([...messages].reverse().flatMap((m) => (m.showcase_id ? [m.showcase_id] : [])))]
        .map((id) => reels[id])
        .filter((r): r is ShowcaseRankingRow => !!r)
        .slice(0, 6),
    [messages, reels],
  );
  const shownMessages = useMemo(() => {
    const q = search?.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        previewText(m.body, false).toLowerCase().includes(q) || personOf(m.author_id).name.toLowerCase().includes(q),
    );
  }, [messages, search]);

  // Carica il file scelto: foto e video nello spazio pubblico dell'app, documenti sul Google Drive dell'autore.
  const uploadPending = async (p: Pending): Promise<Attachment> => {
    if (!me) throw new Error("Accesso richiesto.");
    if (p.kind === "doc") {
      const path = await uploadToDrive(p.file, p.file.name, (sent, total) => setUploading(sent / total));
      const url = await shareDriveFile(path);
      return { kind: "doc", path, url, name: p.file.name, size: p.file.size, mime: p.file.type };
    }
    const supabase = db();
    if (p.kind === "image") {
      const { blob, w, h } = await toJpeg(p.file);
      const path = `${me.id}/chat/${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from(SHOWCASE_BUCKET).upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      return { kind: "image", path, name: p.file.name, w, h };
    }
    const webm = p.file.type === "video/webm";
    const path = `${me.id}/chat/${crypto.randomUUID()}.${webm ? "webm" : "mp4"}`;
    const up = await supabase.storage
      .from(SHOWCASE_BUCKET)
      .upload(path, p.file, { contentType: webm ? "video/webm" : "video/mp4" });
    if (up.error) throw up.error;
    return { kind: "video", path, name: p.file.name, size: p.file.size };
  };

  const send = async () => {
    if (!me || uploading !== null) return;
    const text = draft.trim();
    const file = pending;
    const fallback = attach ? `Ecco il mio reel: ${attach.title}` : "";
    if (!text && !file && !fallback) return;
    let att: Attachment | null = null;
    if (file) {
      setUploading(0);
      try {
        att = await uploadPending(file);
      } catch (e) {
        setUploading(null);
        setError(`Allegato non inviato: ${(e as Error).message}`);
        return;
      }
      setUploading(null);
    }
    const body = encodeMessage(text || (att ? "" : fallback), att);
    setDraft("");
    setPending(null);
    const showcase_id = attach?.id ?? null;
    setAttach(null);
    const { data, error: e } = await db()
      .from("messages")
      .insert({ channel_id: channelId, body, showcase_id })
      .select()
      .single();
    if (e) {
      setError(e.message);
      setDraft(text);
      if (att) void removeAttachment(att);
      return;
    }
    await ensurePeople([me.id]);
    if (showcase_id) await ensureReels([showcase_id]);
    notePreview(data);
    setMessages((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
  };

  const removeAttachment = async (att: Attachment) => {
    try {
      if (att.kind === "doc" && isDrivePath(att.path)) await deleteFromDrive(att.path);
      else await db().storage.from(SHOWCASE_BUCKET).remove([att.path]);
    } catch {
      // Il messaggio è già eliminato: il file resta, ma non è più collegato a nulla.
    }
  };

  // Reazioni: 👍 usa i "mi piace", le altre emoji sono messaggi nascosti collegati al messaggio.
  const reactionsBy = useMemo(() => {
    const out = new Map<string, Map<string, { users: string[]; mine?: MessageRow }>>();
    for (const r of reactions) {
      const x = parseReaction(r.body);
      if (!x) continue;
      const byEmoji = out.get(x.target) ?? new Map();
      const e = byEmoji.get(x.emoji) ?? { users: [] };
      if (!e.users.includes(r.author_id)) e.users.push(r.author_id);
      if (r.author_id === me?.id) e.mine = r;
      byEmoji.set(x.emoji, e);
      out.set(x.target, byEmoji);
    }
    return out;
  }, [reactions, me]);

  const toggleReaction = async (messageId: string, emoji: string) => {
    setPickerFor(null);
    if (!me) return;
    if (emoji === "👍") return toggleLike(messageId);
    const mine = reactionsBy.get(messageId)?.get(emoji)?.mine;
    if (mine) {
      setReactions((rs) => rs.filter((x) => x.id !== mine.id));
      const { error: e } = await db().from("messages").delete().eq("id", mine.id);
      if (e) setError(e.message);
      return;
    }
    const { data, error: e } = await db()
      .from("messages")
      .insert({ channel_id: channelId, body: reactionBody(messageId, emoji) })
      .select()
      .single();
    if (e) return setError(e.message);
    setReactions((rs) => (rs.some((x) => x.id === data.id) ? rs : [...rs, data]));
  };

  const toggleLike = async (messageId: string) => {
    if (!me) return;
    const mine = likesBy.get(messageId)?.includes(me.id);
    if (mine) {
      setLikes((ls) => ls.filter((x) => !(x.message_id === messageId && x.user_id === me.id)));
      await db().from("message_likes").delete().eq("message_id", messageId).eq("user_id", me.id);
    } else {
      setLikes((ls) => [...ls, { message_id: messageId, user_id: me.id }]);
      await db().from("message_likes").insert({ message_id: messageId });
    }
  };

  const [sendingVoice, setSendingVoice] = useState(false);
  const sendVoice = useCallback(
    async ({ blob, seconds, transcript }: Recording) => {
      if (!me) return;
      setSendingVoice(true);
      const supabase = db();
      const path = `${me.id}/${crypto.randomUUID()}.${voiceExtension(blob.type)}`;
      const up = await supabase.storage.from(VOICE_BUCKET).upload(path, blob, { contentType: blob.type });
      if (up.error) {
        setSendingVoice(false);
        setError(`Vocale non inviato: ${up.error.message}`);
        return;
      }
      const { data, error: e } = await supabase
        .from("messages")
        .insert({
          channel_id: channelId,
          body: transcript.slice(0, 4000) || VOICE_PLACEHOLDER,
          audio_path: path,
          audio_seconds: seconds,
        })
        .select()
        .single();
      setSendingVoice(false);
      if (e) {
        await supabase.storage.from(VOICE_BUCKET).remove([path]);
        setError(`Vocale non inviato: ${e.message}`);
        return;
      }
      await ensurePeople([me.id]);
      notePreview(data);
      setMessages((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
    },
    [me, channelId, ensurePeople],
  );

  const remove = async (m: MessageRow) => {
    setMessages((list) => list.filter((x) => x.id !== m.id));
    const { error: e } = await db().from("messages").delete().eq("id", m.id);
    if (e) return setError(e.message);
    if (m.audio_path) await db().storage.from(VOICE_BUCKET).remove([m.audio_path]);
    const { att } = parseMessage(m.body);
    if (att) await removeAttachment(att);
    const mineReactions = reactions.filter((r) => r.author_id === me?.id && parseReaction(r.body)?.target === m.id);
    if (mineReactions.length)
      await db()
        .from("messages")
        .delete()
        .in(
          "id",
          mineReactions.map((r) => r.id),
        );
  };

  const shownChannels = channels.filter((c) => c.id.includes(channelQuery.trim().toLowerCase()));
  const canPost = !me || limitsOf(me.plan).post;

  return (
    <div className="flex h-screen min-h-0 flex-1 max-md:h-[calc(100dvh-3.5rem)] max-md:flex-none">
      {/* Elenco dei canali */}
      <nav
        aria-label="Canali"
        className={`flex w-[18.75rem] shrink-0 flex-col border-r border-line bg-bar max-md:w-full qhd:w-[24rem] ${chosen ? "max-md:hidden" : ""}`}
      >
        <div className="flex flex-col gap-3 px-4 pt-5 pb-3">
          <h1 className="text-xl font-bold">Discussioni</h1>
          <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-field px-3 text-faint focus-within:border-accent/60">
            <IconSearch size={16} />
            <span className="sr-only">Cerca un canale</span>
            <input
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Cerca un canale"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
            />
          </label>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-4">
          <h2 className="px-2 pt-2 pb-2 text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">
            Stanze vocali
          </h2>
          <div className="flex gap-2 px-2">
            {VOICE_ROOMS.map((v) => {
              const people = voice.membersOf(v.id);
              const here = room?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={here}
                  onClick={() => voice.open(v.id)}
                  title={here ? "Apri la stanza" : "Entra nella stanza"}
                  className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl border p-3 text-left ${
                    here ? "border-success/60 bg-success/10" : "border-line bg-card hover:border-accent/40"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold">
                    <span
                      className={`size-2 shrink-0 rounded-full ${people.length ? "bg-success" : "bg-faint/50"}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{v.name}</span>
                  </span>
                  <span className="flex min-h-6 items-center">
                    {people.slice(0, 2).map((p, k) => (
                      <span key={p.id} className={`rounded-full border-2 border-card ${k ? "-ml-1.5" : ""}`}>
                        <Avatar name={p.name} initials={p.initials} color={p.color} size={22} />
                      </span>
                    ))}
                    <span className={`text-[0.75rem] whitespace-nowrap text-faint ${people.length ? "ml-1.5" : ""}`}>
                      {here ? "Sei dentro" : people.length ? `${people.length} dentro` : "Vuota · entra"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {roomBar && <div className="mx-2 mt-2 overflow-hidden rounded-xl">{roomBar}</div>}
          {voice.error && <p className="px-2 pt-2 text-[0.75rem] text-danger">{voice.error}</p>}

          <div className="flex items-center justify-between px-2 pt-5 pb-1">
            <h2 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Canali</h2>
            {me?.isAdmin && (
              <NewChannelButton
                channels={channels}
                onCreated={(c) => {
                  setChannels((cs) => [...cs, c]);
                  setChannel(c.id);
                }}
              />
            )}
          </div>
          {shownChannels.map((c) => {
            const on = c.id === channel?.id;
            const n = c.id === activeId ? 0 : (unread[c.id] ?? 0);
            const last = previews[c.id];
            const author = last ? personOf(last.author_id) : null;
            const text = last ? previewText(last.body, !!last.audio_path) : c.topic;
            return (
              <div key={c.id} className="group relative flex flex-col">
                <button
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => setChannel(c.id)}
                  className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left ${
                    on ? "md:bg-accent/15 md:ring-1 md:ring-accent/30" : "hover:bg-white/5"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-lg font-semibold ${
                      on ? "md:bg-accent/30 md:text-white" : ""
                    } bg-raised text-muted`}
                  >
                    #
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-[0.9375rem] ${n ? "font-bold text-white" : "font-medium"}`}>
                        {c.id}
                      </span>
                      {last && (
                        <span className="shrink-0 text-[0.6875rem] text-faint">{shortWhen(last.created_at)}</span>
                      )}
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[0.8125rem] ${n ? "text-ink-soft" : "text-faint"}`}>
                        {author && last
                          ? `${last.author_id === me?.id ? "Tu" : author.name.split(" ")[0]}: ${text}`
                          : text}
                      </span>
                      {n > 0 && (
                        <span className="min-w-5 shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-center text-[0.6875rem] font-bold text-white">
                          {n}
                          <span className="sr-only"> non letti</span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {me?.isAdmin && (
                  <DeleteChannelButton
                    channel={c}
                    onError={setError}
                    onDeleted={(id) => {
                      const rest = channels.filter((x) => x.id !== id);
                      setChannels(rest);
                      if (id === channel?.id && rest[0]) setChannel(rest[0].id);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </nav>

      {/* Conversazione */}
      <main className={`flex min-h-0 min-w-0 flex-1 flex-col ${chosen ? "" : "max-md:hidden"}`}>
        <header className="flex min-h-16 items-center gap-3 border-b border-line px-6 py-2.5 max-md:px-3">
          <button
            type="button"
            aria-label="Torna ai canali"
            onClick={backToList}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 md:hidden"
          >
            <IconArrowLeft size={20} />
          </button>
          {search === null ? (
            <>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/30 text-lg font-semibold"
              >
                #
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="truncate text-[1rem] font-bold">{channel?.id ?? channelId}</h2>
                <span className="truncate text-[0.8125rem] text-faint">
                  <span className="text-success">● {onlineIds.length} online</span> · {members.toLocaleString("it-IT")}{" "}
                  {members === 1 ? "membro" : "membri"}
                  {channel && ` · ${channel.topic}`}
                </span>
              </div>
              <button
                type="button"
                aria-label="Cerca nella conversazione"
                onClick={() => setSearch("")}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-white/10"
              >
                <IconSearch size={18} />
              </button>
            </>
          ) : (
            <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-accent/60 bg-field px-3 text-faint">
              <IconSearch size={16} />
              <span className="sr-only">Cerca in #{channelId}</span>
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setSearch(null)}
                placeholder={`Cerca in #${channelId}`}
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
              />
              <button
                type="button"
                aria-label="Chiudi la ricerca"
                onClick={() => setSearch(null)}
                className="flex size-7 items-center justify-center rounded-md hover:bg-white/10"
              >
                <IconClose size={14} />
              </button>
            </label>
          )}
        </header>
        {roomBar && <div className="md:hidden">{roomBar}</div>}

        <div
          ref={list}
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-6 py-5 max-md:px-3 qhd:px-10"
          aria-live="polite"
        >
          <div className={messages.length === 0 ? "flex-1 qhd:hidden" : "flex-1"} />
          {loading ? (
            <p className="text-center text-sm text-faint">Caricamento…</p>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center qhd:m-auto qhd:w-full qhd:max-w-[34rem] qhd:gap-3.5 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-white/[0.025] qhd:px-10 qhd:py-9 qhd:text-center">
              <span
                aria-hidden="true"
                className="hidden size-14 items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-2xl font-bold text-accent-soft qhd:flex"
              >
                #
              </span>
              <h2 className="hidden text-xl font-bold qhd:block">Benvenuto in #{channelId}</h2>
              <p className="text-center text-sm text-faint qhd:text-[0.9375rem] qhd:leading-relaxed qhd:text-muted">
                <span className="qhd:hidden">Nessun messaggio in #{channelId}. Scrivi il primo.</span>
                <span className="hidden qhd:inline">
                  {channel?.topic ? `${channel.topic}. ` : ""}Nessun messaggio ancora: scrivi il primo messaggio o
                  allega uno showreel qui sotto.
                </span>
              </p>
            </div>
          ) : search && shownMessages.length === 0 ? (
            <p className="text-center text-sm text-faint">Nessun messaggio contiene «{search}».</p>
          ) : null}
          {!loading &&
            shownMessages.map((m, i) => {
              const p = personOf(m.author_id);
              const who = likesBy.get(m.id) ?? [];
              const isLiked = !!me && who.includes(me.id);
              const mine = m.author_id === me?.id;
              const reel = m.showcase_id ? reels[m.showcase_id] : undefined;
              const newDay = i === 0 || dayLabel(shownMessages[i - 1].created_at) !== dayLabel(m.created_at);
              const parsed = parseMessage(m.body);
              const counts: ReactionCount[] = [
                ...(who.length ? [{ emoji: "👍", count: who.length, mine: isLiked }] : []),
                ...[...(reactionsBy.get(m.id) ?? new Map<string, { users: string[]; mine?: MessageRow }>())].map(
                  ([emoji, r]) => ({ emoji, count: r.users.length, mine: !!r.mine }),
                ),
              ];
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="my-3 flex items-center gap-3 text-[0.75rem] font-semibold text-faint">
                      <span className="h-px flex-1 bg-line" />
                      {dayLabel(m.created_at)}
                      <span className="h-px flex-1 bg-line" />
                    </div>
                  )}
                  <SwipeToDelete
                    enabled={mine}
                    onDelete={() => void remove(m)}
                    className="group relative flex gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.03]"
                  >
                    <Avatar name={p.name} initials={p.initials} color={p.color} src={p.avatar} size={40} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-baseline gap-2">
                        <span className="truncate text-[0.9375rem] font-bold">{p.name}</span>
                        {mine ? (
                          <span className="rounded bg-accent/20 px-1.5 text-[0.6875rem] font-semibold text-accent-soft">
                            tu
                          </span>
                        ) : (
                          p.role && <span className="truncate text-[0.75rem] text-faint">{p.role}</span>
                        )}
                        <time className="shrink-0 text-[0.75rem] text-faint" dateTime={m.created_at}>
                          {formatClock(m.created_at)}
                        </time>
                      </div>
                      {m.audio_path ? (
                        <div className="flex flex-col gap-1.5">
                          <VoiceMessage path={m.audio_path} seconds={m.audio_seconds ?? 0} />
                          {m.body !== VOICE_PLACEHOLDER && (
                            <p className="max-w-[35rem] border-l-2 border-line-strong pl-3 text-[0.875rem] leading-relaxed break-words whitespace-pre-wrap text-muted select-text">
                              <span className="sr-only">Trascrizione: </span>
                              {m.body}
                            </p>
                          )}
                        </div>
                      ) : (
                        <>
                          {parsed.text && (
                            <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap text-[#e3e6ec] select-text">
                              {parsed.text}
                            </p>
                          )}
                          {parsed.att && <AttachmentView att={parsed.att} />}
                        </>
                      )}
                      {reel && <ReelCard reel={reel} />}
                      {/* Sul telefono, sotto il messaggio anche Rispondi ed Elimina. */}
                      <ReactionsRow
                        reactions={counts}
                        pickerOpen={pickerFor === m.id}
                        onToggle={(e) => void toggleReaction(m.id, e)}
                        onPicker={() => setPickerFor((x) => (x === m.id ? null : m.id))}
                      >
                        <span className="hidden gap-1.5 [@media(hover:none)]:flex">
                          <button
                            type="button"
                            onClick={() => setDraft(`@${p.name} `)}
                            className="h-9 rounded-full border border-line-strong px-3.5 text-[0.875rem] text-muted"
                          >
                            Rispondi
                          </button>
                          {mine && (
                            <button
                              type="button"
                              aria-label="Elimina messaggio"
                              onClick={() => void remove(m)}
                              className="flex h-9 items-center rounded-full border border-line-strong px-3 text-faint"
                            >
                              <IconTrash size={16} />
                            </button>
                          )}
                        </span>
                      </ReactionsRow>
                    </div>
                    {/* Azioni rapide al passaggio del mouse */}
                    <div className="absolute -top-3 right-3 hidden items-center gap-0.5 rounded-lg border border-line-strong bg-raised p-0.5 shadow-lg group-focus-within:flex group-hover:flex [@media(hover:none)]:!hidden">
                      <QuickReactions onPick={(e) => void toggleReaction(m.id, e)} />
                      <button
                        type="button"
                        onClick={() => setDraft(`@${p.name} `)}
                        className="h-8 rounded-md px-2 text-[0.8125rem] text-muted hover:bg-white/10"
                      >
                        Rispondi
                      </button>
                      {mine && (
                        <button
                          type="button"
                          aria-label="Elimina messaggio"
                          onClick={() => void remove(m)}
                          className="flex size-8 items-center justify-center rounded-md text-faint hover:bg-white/10 hover:text-danger"
                        >
                          <IconTrash size={14} />
                        </button>
                      )}
                    </div>
                  </SwipeToDelete>
                </Fragment>
              );
            })}
        </div>

        {error && (
          <p role="alert" className="px-6 pb-2 text-[0.8125rem] text-danger max-md:px-3">
            {error}
          </p>
        )}
        {!canPost ? (
          <div className="px-6 pt-2 pb-5 max-md:px-3 max-md:pb-3">
            <div className="rounded-xl border border-line bg-card px-4 py-3">
              <PlanNotice>
                Con il piano Free puoi leggere le discussioni e mettere &quot;mi piace&quot;; per scrivere serve un
                piano Studente, Pro o Studio.
              </PlanNotice>
            </div>
          </div>
        ) : (
          <form
            className="relative px-6 pt-2 pb-5 max-md:px-3 max-md:pb-3 qhd:mx-auto qhd:w-full qhd:max-w-[68rem] qhd:px-8 qhd:pb-7"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            {attach && (
              <div className="mb-2 flex items-center gap-2 text-[0.8125rem] text-muted">
                <IconFilm size={14} className="text-accent-soft" />
                Allegato: <strong className="truncate text-ink">{attach.title}</strong>
                <button type="button" onClick={() => setAttach(null)} className="text-faint underline">
                  rimuovi
                </button>
              </div>
            )}
            {pending && (
              <PendingAttachment
                pending={pending}
                progress={uploading}
                onRemove={() => {
                  if (pending.url) URL.revokeObjectURL(pending.url);
                  setPending(null);
                }}
              />
            )}
            <VoiceComposer
              onRecorded={sendVoice}
              sending={sendingVoice}
              ready={!!draft.trim() || !!attach || !!pending}
            >
              <ComposerExtras
                myReels={myReels}
                onReel={(r) => {
                  setPending(null);
                  setAttach(r);
                }}
                onFile={(f) => {
                  setAttach(null);
                  setError(null);
                  setPending(f);
                }}
                onEmoji={(e) => setDraft((d) => d + e)}
                onError={setError}
              />
              <label className="flex min-w-0 flex-1">
                <span className="sr-only">Messaggio</span>
                <input
                  value={draft}
                  maxLength={3500}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Scrivi in #${channelId}`}
                  className="min-h-10 min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-faint"
                />
              </label>
            </VoiceComposer>
          </form>
        )}
      </main>

      {/* Informazioni sul canale, solo su schermi larghi */}
      <aside className="flex w-[16.25rem] shrink-0 flex-col gap-6 overflow-y-auto border-l border-line px-5 py-5 max-xl:hidden qhd:w-[23rem] qhd:gap-5 qhd:bg-white/[0.01] qhd:px-6 qhd:py-6">
        <section className="flex flex-col gap-1.5 qhd:gap-2.5 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-card qhd:p-5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Informazioni</h3>
          <p className="text-[0.875rem] leading-relaxed text-ink-soft">{channel?.topic ?? ""}</p>
        </section>
        <section className="flex flex-col gap-2.5 qhd:gap-3 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-card qhd:p-5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">
            Online ora · {onlineIds.length}
          </h3>
          {onlineIds.slice(0, 12).map((id) => {
            const p = personOf(id);
            return (
              <div key={id} className="flex items-center gap-2.5">
                <span className="relative">
                  <Avatar name={p.name} initials={p.initials} color={p.color} src={p.avatar} size={32} />
                  <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-canvas bg-success qhd:border-card" />
                </span>
                <span className="truncate text-[0.875rem]">{id === me?.id ? `${p.name} (tu)` : p.name}</span>
              </div>
            );
          })}
          {onlineIds.length > 12 && (
            <span className="text-[0.8125rem] text-faint">e altri {onlineIds.length - 12}</span>
          )}
        </section>
        <section className="flex flex-col gap-2.5 qhd:gap-3 qhd:rounded-2xl qhd:border qhd:border-line qhd:bg-card qhd:p-5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Reel condivisi</h3>
          {sharedReels.length === 0 ? (
            <p className="text-[0.8125rem] text-faint">Ancora nessun reel in questo canale.</p>
          ) : (
            sharedReels.map((r) => {
              const thumb = showcaseUrl(r.thumbnail_path);
              return (
                <Link
                  key={r.id}
                  href={`/classifica?reel=${r.id}`}
                  className="flex items-center gap-2.5 rounded-lg hover:bg-white/5"
                >
                  <span
                    className="h-10 w-16 shrink-0 rounded-md bg-[#1c1214] bg-cover bg-center"
                    style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[0.8125rem] font-semibold">{r.title}</span>
                    <span className="text-[0.75rem] text-faint">{formatTime(Math.round(r.duration_seconds))}</span>
                  </span>
                </Link>
              );
            })
          )}
        </section>
      </aside>
    </div>
  );
}

/** Ora per i messaggi di oggi, "ieri", poi giorno della settimana o data. */
function shortWhen(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (days <= 0) return formatClock(iso);
  if (days === 1) return "ieri";
  if (days < 7) return d.toLocaleDateString("it-IT", { weekday: "short" });
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

function ReelCard({ reel }: { reel: ShowcaseRankingRow }) {
  const thumb = showcaseUrl(reel.thumbnail_path);
  return (
    <Link
      href={`/classifica?reel=${reel.id}`}
      className="group/reel mt-1 flex w-full max-w-[22.5rem] flex-col overflow-hidden rounded-xl border border-white/10 bg-card hover:border-accent/40"
    >
      <span
        className="relative block aspect-video bg-[#1c1214] bg-cover bg-center"
        style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
      >
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-black/45 backdrop-blur group-hover/reel:bg-accent">
            <IconPlay size={18} />
          </span>
        </span>
        <span className="absolute right-2 bottom-2 rounded bg-black/60 px-1.5 text-xs font-semibold">
          {formatTime(Math.round(reel.duration_seconds))}
        </span>
      </span>
      <span className="flex items-center gap-2 px-3 py-2.5">
        <IconFilm size={16} className="shrink-0 text-accent-soft" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[0.875rem] font-bold">{reel.title}</span>
          <span className="text-[0.75rem] text-faint">
            {reel.category} · {reel.height >= 1000 ? "1080p+" : `${reel.height}p`} · {reel.votes} voti
          </span>
        </span>
      </span>
    </Link>
  );
}

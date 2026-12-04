"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconMic, IconPlay, IconPlus, IconSend, IconThumb, IconTrash } from "@/components/icons";
import { Avatar, useMe } from "@/lib/me";
import { formatTime } from "@/lib/reel-store";
import { dayLabel, db, formatClock, loadPeople, loadShowcase, personOf, showcaseUrl } from "@/lib/supabase/community";
import type { ChannelRow, MessageRow, ShowcaseRankingRow } from "@/lib/supabase/types";
import { useVoiceRooms } from "@/lib/voice";
import {
  MAX_VOICE_SECONDS,
  VOICE_BUCKET,
  VoiceMessage,
  useRecorder,
  voiceExtension,
  type Recording,
} from "./voice-message";

const VOICE_ROOMS = [
  { id: "review-live", name: "Review live" },
  { id: "lounge", name: "Lounge" },
];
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
  const [online, setOnline] = useState(0);
  const [, setPeopleVersion] = useState(0);
  const [draft, setDraft] = useState("");
  const [attach, setAttach] = useState<ShowcaseRankingRow | null>(null);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const list = useRef<HTMLDivElement>(null);

  const channelId = params.get("canale") ?? "feedback-showreel";
  const channel = channels.find((c) => c.id === channelId) ?? channels[0];
  const voice = useVoiceRooms(
    VOICE_ROOMS.map((r) => r.id),
    me,
  );

  const setChannel = (id: string) => router.replace(`/discussioni?canale=${encodeURIComponent(id)}`, { scroll: false });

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
              .gt("created_at", lastRead[c.id] ?? "1970-01-01");
            return [c.id, n ?? 0] as const;
          }),
        );
        if (!cancelled) setUnread(Object.fromEntries(counts));
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [me]);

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
          .order("created_at", { ascending: false })
          .limit(PAGE);
        if (e) throw e;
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
    const lastRead = readLastRead();
    lastRead[channelId] = new Date().toISOString();
    localStorage.setItem(LAST_READ_KEY, JSON.stringify(lastRead));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- azzera il contatore del canale aperto
    setUnread((u) => ({ ...u, [channelId]: 0 }));
  }, [channelId, messages.length]);

  // Tempo reale: nuovi messaggi, eliminazioni, "mi piace", persone online.
  useEffect(() => {
    if (!me) return;
    const supabase = db();
    const ch = supabase
      .channel("discussioni")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async ({ new: row }) => {
        const m = row as MessageRow;
        if (m.channel_id !== channelId) {
          if (m.author_id !== me.id) setUnread((u) => ({ ...u, [m.channel_id]: (u[m.channel_id] ?? 0) + 1 }));
          return;
        }
        await Promise.all([ensurePeople([m.author_id]), m.showcase_id ? ensureReels([m.showcase_id]) : null]);
        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, ({ old }) => {
        setMessages((list) => list.filter((x) => x.id !== (old as { id: string }).id));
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
      .on("presence", { event: "sync" }, () => setOnline(Object.keys(presence.presenceState()).length))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void presence.track({ at: Date.now() });
      });
    return () => {
      void supabase.removeChannel(ch);
      void supabase.removeChannel(presence);
    };
  }, [channelId, me, ensurePeople, ensureReels]);

  // Si scorre in fondo all'arrivo di nuovi messaggi.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length, channelId]);

  const likesBy = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const l of likes) out.set(l.message_id, [...(out.get(l.message_id) ?? []), l.user_id]);
    return out;
  }, [likes]);

  const recentAuthors = useMemo(
    () => [...new Set([...messages].reverse().map((m) => m.author_id))].slice(0, 3),
    [messages],
  );

  const send = async () => {
    const body = draft.trim() || (attach ? `Ecco il mio reel: ${attach.title}` : "");
    if (!body || !me) return;
    setDraft("");
    const showcase_id = attach?.id ?? null;
    setAttach(null);
    const { data, error: e } = await db()
      .from("messages")
      .insert({ channel_id: channelId, body, showcase_id })
      .select()
      .single();
    if (e) {
      setError(e.message);
      setDraft(body);
      return;
    }
    await ensurePeople([me.id]);
    if (showcase_id) await ensureReels([showcase_id]);
    setMessages((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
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
    async ({ blob, seconds }: Recording) => {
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
        .insert({ channel_id: channelId, body: "Messaggio vocale", audio_path: path, audio_seconds: seconds })
        .select()
        .single();
      setSendingVoice(false);
      if (e) {
        await supabase.storage.from(VOICE_BUCKET).remove([path]);
        setError(`Vocale non inviato: ${e.message}`);
        return;
      }
      await ensurePeople([me.id]);
      setMessages((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
    },
    [me, channelId, ensurePeople],
  );
  const rec = useRecorder(sendVoice);

  const remove = async (m: MessageRow) => {
    setMessages((list) => list.filter((x) => x.id !== m.id));
    const { error: e } = await db().from("messages").delete().eq("id", m.id);
    if (e) return setError(e.message);
    if (m.audio_path) await db().storage.from(VOICE_BUCKET).remove([m.audio_path]);
  };

  return (
    <div className="flex min-h-screen flex-1 flex-wrap max-md:min-h-0">
      <nav
        aria-label="Canali"
        className="bg-nav flex min-w-[220px] flex-[0_1_264px] flex-col gap-1 border-l border-white/10 px-3 py-5.5 max-md:flex-[1_1_100%]"
      >
        <h1 className="px-3 pt-1 pb-2.5 text-[13px] tracking-[0.08em] text-nav-muted uppercase">Canali</h1>
        {channels.map((c) => {
          const on = c.id === channel?.id;
          const n = unread[c.id] ?? 0;
          return (
            <button
              key={c.id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => setChannel(c.id)}
              className={`flex min-h-11 items-center gap-3 rounded-[9px] border-l-[3px] px-3 text-left text-[15px] font-medium ${
                on
                  ? "border-accent-soft bg-white/[0.13] text-white"
                  : "border-transparent text-nav-text hover:bg-white/[0.06]"
              }`}
            >
              <span aria-hidden="true" className="text-lg text-nav-muted">
                #
              </span>
              <span className="flex-1 truncate">{c.id}</span>
              {n > 0 && !on && (
                <span className="min-w-5 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                  {n}
                  <span className="sr-only"> non letti</span>
                </span>
              )}
            </button>
          );
        })}
        <h2 className="px-3 pt-5.5 pb-2.5 text-[13px] tracking-[0.08em] text-nav-muted uppercase">Vocali</h2>
        {VOICE_ROOMS.map((v) => {
          const people = voice.members[v.id] ?? [];
          const here = voice.joined === v.id;
          return (
            <div key={v.id} className="flex flex-col">
              <button
                type="button"
                aria-pressed={here}
                onClick={() => (here ? voice.leave() : voice.join(v.id))}
                className={`flex min-h-11 items-center gap-3 rounded-[9px] border-l-[3px] px-3 text-left text-[15px] font-medium ${
                  here
                    ? "border-success bg-white/[0.13] text-white"
                    : "border-transparent text-nav-text hover:bg-white/[0.06]"
                }`}
              >
                <IconMic size={17} className={here ? "text-success" : "text-nav-muted"} />
                <span className="flex-1">{v.name}</span>
                <span className="text-[13px] text-nav-muted" aria-label={`${people.length} persone`}>
                  {people.length}
                </span>
              </button>
              {people.length > 0 && (
                <ul className="flex flex-col gap-1 py-1 pl-10 text-[13px] text-nav-text">
                  {people.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <span className={`size-1.5 rounded-full ${p.muted ? "bg-nav-muted" : "bg-success"}`} />
                      <span className="truncate">{p.id === me?.id ? `${p.name} (tu)` : p.name}</span>
                      {p.muted && <span className="text-nav-muted">· muto</span>}
                    </li>
                  ))}
                </ul>
              )}
              {here && (
                <div className="flex gap-2 py-1.5 pl-10">
                  <button
                    type="button"
                    onClick={() => void voice.toggleMute()}
                    className="min-h-8 rounded-md border border-white/20 px-2.5 text-[12px] text-white"
                  >
                    {voice.muted ? "Riattiva microfono" : "Silenzia"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void voice.leave()}
                    className="min-h-8 rounded-md border border-[#f29a8a]/50 px-2.5 text-[12px] text-[#f5b2a6]"
                  >
                    Esci
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {voice.error && <p className="px-3 pt-2 text-[12px] text-[#f5b2a6]">{voice.error}</p>}
      </nav>

      <main className="flex h-screen min-w-0 flex-[999_1_480px] flex-col max-md:h-[80vh]">
        <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-line px-7 py-3 max-md:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3.5">
            <span aria-hidden="true" className="text-[22px] text-muted">
              #
            </span>
            <h2 className="text-[17px] font-bold">{channel?.id ?? channelId}</h2>
            {channel && <span className="text-[15px] text-faint">· {channel.topic}</span>}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex">
              {recentAuthors.map((id, k) => {
                const p = personOf(id);
                return (
                  <span key={id} className={`rounded-full border-2 border-canvas ${k ? "-ml-2" : ""}`}>
                    <Avatar name={p.name} initials={p.initials} color={p.color} size={28} />
                  </span>
                );
              })}
            </div>
            <span className="text-[15px] text-faint">
              {members.toLocaleString("it-IT")} {members === 1 ? "membro" : "membri"} · {online} online
            </span>
          </div>
        </header>

        <div
          ref={list}
          className="flex flex-1 flex-col gap-5.5 overflow-y-auto px-7 py-5.5 max-md:px-4"
          aria-live="polite"
        >
          <div className="flex-1" />
          {loading ? (
            <p className="text-center text-sm text-faint">Caricamento…</p>
          ) : messages.length === 0 ? (
            <p className="text-center text-sm text-faint">Nessun messaggio in #{channelId}. Scrivi il primo.</p>
          ) : null}
          {!loading &&
            messages.map((m, i) => {
              const p = personOf(m.author_id);
              const who = likesBy.get(m.id) ?? [];
              const isLiked = !!me && who.includes(me.id);
              const reel = m.showcase_id ? reels[m.showcase_id] : undefined;
              const newDay = i === 0 || dayLabel(messages[i - 1].created_at) !== dayLabel(m.created_at);
              return (
                <Fragment key={m.id}>
                  {newDay && <div className="text-center text-[13px] text-faint">{dayLabel(m.created_at)}</div>}
                  <article className="group flex gap-3.5">
                    <Avatar name={p.name} initials={p.initials} color={p.color} size={40} />
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[15px] font-bold">{p.name}</span>
                        {p.role && <span className="text-[13px] text-faint">{p.role}</span>}
                        <time className="text-[13px] text-faint" dateTime={m.created_at}>
                          {formatClock(m.created_at)}
                        </time>
                      </div>
                      {m.audio_path ? (
                        <VoiceMessage path={m.audio_path} seconds={m.audio_seconds ?? 0} />
                      ) : (
                        <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap text-[#e3e6ec]">
                          {m.body}
                        </p>
                      )}
                      {reel && <ReelCard reel={reel} />}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          aria-pressed={isLiked}
                          onClick={() => void toggleLike(m.id)}
                          className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] ${
                            isLiked ? "border-accent bg-accent/20" : "border-line-strong"
                          }`}
                        >
                          <IconThumb size={14} className="text-warning" />
                          {who.length}
                          <span className="sr-only">mi piace</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraft(`@${p.name} `)}
                          className="min-h-8 rounded-md border border-line-strong px-3 text-[13px] text-muted"
                        >
                          Rispondi
                        </button>
                        {m.author_id === me?.id && (
                          <button
                            type="button"
                            aria-label="Elimina messaggio"
                            onClick={() => void remove(m)}
                            className="min-h-8 rounded-md border border-transparent px-2 text-faint opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                          >
                            <IconTrash size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                </Fragment>
              );
            })}
        </div>

        {error && (
          <p role="alert" className="px-7 pb-2 text-[13px] text-danger">
            {error}
          </p>
        )}
        <form
          className="relative px-7 pt-2 pb-6 max-md:px-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {attach && (
            <div className="mb-2 flex items-center gap-2 text-[13px] text-muted">
              Allegato: <strong className="text-ink">{attach.title}</strong>
              <button type="button" onClick={() => setAttach(null)} className="text-faint underline">
                rimuovi
              </button>
            </div>
          )}
          {menu && (
            <div className="absolute bottom-[84px] left-7 z-10 flex w-80 flex-col rounded-xl border border-line-strong bg-raised p-1.5 shadow-2xl">
              <span className="px-2.5 py-1.5 text-xs text-faint">Allega un tuo reel pubblicato</span>
              {myReels.length === 0 ? (
                <span className="px-2.5 py-2 text-sm text-muted">
                  Nessun reel pubblicato.{" "}
                  <Link href="/esporta" className="text-accent-soft underline">
                    Pubblicalo da Esporta
                  </Link>
                </span>
              ) : (
                myReels.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setAttach(r);
                      setMenu(false);
                    }}
                    className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-white/10"
                  >
                    <span className="truncate">{r.title}</span>
                    <span className="text-xs text-faint">{formatTime(Math.round(r.duration_seconds))}</span>
                  </button>
                ))
              )}
            </div>
          )}
          {rec.state === "recording" ? (
            <div
              role="group"
              aria-label="Registrazione del messaggio vocale"
              className="flex min-h-[52px] items-center gap-3.5 rounded-[10px] border border-danger/60 bg-bar pr-2 pl-3"
            >
              <button
                type="button"
                onClick={rec.cancel}
                aria-label="Annulla la registrazione"
                className="flex size-9 items-center justify-center rounded-md text-faint hover:bg-white/10 hover:text-danger"
              >
                <IconTrash size={17} />
              </button>
              <span className="size-2.5 animate-pulse rounded-full bg-danger" aria-hidden />
              <span className="flex-1 text-[15px] tabular-nums" aria-live="off">
                {formatTime(Math.floor(rec.elapsed))}
                <span className="text-faint"> / {formatTime(MAX_VOICE_SECONDS)}</span>
              </span>
              <button
                type="button"
                onClick={rec.send}
                className="inline-flex min-h-9 items-center gap-2 rounded-md bg-accent px-3.5 text-[14px] font-semibold text-white hover:bg-accent/85"
              >
                <IconSend size={15} /> Invia
              </button>
            </div>
          ) : (
            <label className="flex min-h-[52px] items-center gap-3.5 rounded-[10px] border border-line-strong bg-bar pr-3 pl-3">
              <button
                type="button"
                aria-label="Allega un reel"
                aria-expanded={menu}
                onClick={() => setMenu((x) => !x)}
                className="flex size-8 items-center justify-center rounded-md text-faint hover:bg-white/10 hover:text-ink"
              >
                <IconPlus size={16} />
              </button>
              <span className="sr-only">Messaggio</span>
              <input
                value={draft}
                maxLength={4000}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Scrivi in #${channelId}`}
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
              />
              <button
                type="button"
                aria-label="Registra un messaggio vocale"
                title="Registra un messaggio vocale"
                disabled={rec.state !== "idle" || sendingVoice}
                onClick={() => void rec.start()}
                className="flex size-9 items-center justify-center rounded-md text-faint hover:bg-white/10 hover:text-ink disabled:opacity-50"
              >
                <IconMic size={18} />
              </button>
              <kbd className="rounded-[5px] border border-white/20 px-1.5 py-0.5 font-sans text-[11px] text-faint">
                Invio
              </kbd>
            </label>
          )}
          {(rec.error || sendingVoice || rec.state === "starting") && (
            <p
              role={rec.error ? "alert" : "status"}
              className={`mt-2 text-[13px] ${rec.error ? "text-danger" : "text-muted"}`}
            >
              {rec.error ?? (sendingVoice ? "Invio del messaggio vocale…" : "Attivazione del microfono…")}
            </p>
          )}
        </form>
      </main>
    </div>
  );
}

function ReelCard({ reel }: { reel: ShowcaseRankingRow }) {
  const thumb = showcaseUrl(reel.thumbnail_path);
  return (
    <div className="flex max-w-[420px] flex-wrap items-start gap-3.5 rounded-xl border border-white/10 bg-card p-2.5">
      <div
        className="relative h-[78px] w-[140px] shrink-0 rounded-lg bg-[#1c1214] bg-cover bg-center"
        style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
      >
        <span className="absolute right-2 bottom-1.5 rounded bg-black/60 px-1 text-xs font-semibold">
          {formatTime(Math.round(reel.duration_seconds))}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[15px] font-bold">{reel.title}</span>
        <span className="text-[13px] text-faint">
          {reel.category} · {reel.height >= 1000 ? "1080p+" : `${reel.height}p`} · {reel.votes} voti
        </span>
        <Link
          href={`/classifica?reel=${reel.id}`}
          className="mt-1.5 inline-flex min-h-9 items-center gap-2 self-start rounded-md border border-line-strong bg-raised px-3.5 text-sm font-medium"
        >
          <IconPlay size={12} /> Riproduci
        </Link>
      </div>
    </div>
  );
}

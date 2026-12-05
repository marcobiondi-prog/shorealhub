"use client";

import Link from "next/link";
import { useState } from "react";
import { IconArrowLeft, IconFilm, IconPlay, IconSearch } from "@/components/icons";
import { SwipeToDelete } from "./swipe-to-delete";
import { LocalAttachmentView, PendingAttachment, type Pending } from "./attachments";
import { ComposerExtras } from "./composer-extras";
import { QuickReactions, ReactionsRow, type ReactionCount } from "./reactions";
import { VoiceComposer } from "./voice-composer";
import { VoiceRoomBar } from "@/components/voice-room";
import { DEMO_ROOM_PEOPLE, useVoiceSession } from "@/lib/voice-session";
import { channels, currentUser, initialMessages, voiceRooms, type Message } from "@/lib/data";

const previews: Record<string, { who: string; text: string; time: string }> = {
  generale: { who: "Anna B.", text: "Benvenuti ai nuovi arrivati!", time: "09:12" },
  "feedback-showreel": { who: "Studio Bluehour", text: "Alle 15:00 facciamo una review live…", time: "10:47" },
  "modellazione-3d": { who: "Luca M.", text: "Qualcuno ha provato il nuovo denoiser?", time: "ieri" },
  "motion-design": { who: "Chiara", text: "Ecco il pack di transizioni che dicevo", time: "ieri" },
  "opportunità-lavoro": { who: "Agenzia Fluo", text: "Cerchiamo un editor freelance per 3 settimane", time: "lun" },
};
const online: [string, string, string][] = [
  ["Marco Leone", "ML", "#9c5468"],
  ["Anna Bassi", "AB", "#3e7f6a"],
  ["Luca Monti", "LM", "#8c7448"],
  ["Studio Bluehour", "SB", "#3e6f8a"],
];
const reactionsOf: Record<string, [string, number][]> = {
  m1: [
    ["🔥", 4],
    ["👏", 2],
  ],
};

function Dot({ initials, color, size = "size-9" }: { initials: string; color: string; size?: string }) {
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full text-[0.75rem] font-bold text-white`}
      style={{ background: color }}
    >
      {initials}
    </span>
  );
}

export function DemoChat() {
  const [channelId, setChannelId] = useState("feedback-showreel");
  // Sul telefono si vede la lista dei canali oppure la conversazione, come nelle app di messaggi.
  const [openOnPhone, setOpenOnPhone] = useState(false);
  const [byChannel, setByChannel] = useState<Record<string, Message[]>>({ "feedback-showreel": initialMessages });
  // Reazioni per messaggio: emoji → quante e se c'è anche la tua.
  const [reacts, setReacts] = useState<Record<string, ReactionCount[]>>(() =>
    Object.fromEntries(
      initialMessages.map((m) => [
        m.id,
        [
          ...(m.likes !== undefined ? [{ emoji: "👍", count: m.likes, mine: false }] : []),
          ...(reactionsOf[m.id] ?? []).map(([emoji, count]) => ({ emoji, count, mine: false })),
        ],
      ]),
    ),
  );
  const [files, setFiles] = useState<Record<string, Pending>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const toggle = (id: string, emoji: string) => {
    setPickerFor(null);
    setReacts((all) => {
      const list = all[id] ?? [];
      const r = list.find((x) => x.emoji === emoji);
      const next = !r
        ? [...list, { emoji, count: 1, mine: true }]
        : list
            .map((x) => (x.emoji === emoji ? { ...x, count: x.count + (x.mine ? -1 : 1), mine: !x.mine } : x))
            .filter((x) => x.count > 0);
      return { ...all, [id]: next };
    });
  };
  const [draft, setDraft] = useState("");
  const voice = useVoiceSession();
  const room = voice.room;
  const roomBar = room ? (
    <VoiceRoomBar
      name={room.name}
      count={voice.people.length}
      muted={voice.muted}
      anyoneTalking
      onOpen={voice.show}
      onMute={voice.toggleMute}
      onLeave={voice.leave}
    />
  ) : null;
  const [query, setQuery] = useState("");

  const channel = channels.find((c) => c.id === channelId)!;
  const messages = byChannel[channelId] ?? [];
  const shown = channels.filter((c) => c.id.includes(query.trim().toLowerCase()));

  const send = () => {
    const text = draft.trim();
    if (!text && !pending) return;
    const now = new Date();
    const msg: Message = {
      id: `${channelId}-${messages.length}-${now.getTime()}`,
      author: currentUser.name,
      initials: currentUser.initials,
      color: "#5c6478",
      time: now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }),
      text,
    };
    setByChannel((s) => ({ ...s, [channelId]: [...(s[channelId] ?? []), msg] }));
    if (pending) setFiles((f) => ({ ...f, [msg.id]: pending }));
    setPending(null);
    setDraft("");
  };

  return (
    <div className="flex h-screen min-h-0 flex-1 max-md:h-[calc(100dvh-3.5rem)] max-md:flex-none">
      {/* Elenco canali */}
      <nav
        aria-label="Canali"
        className={`flex w-[18.75rem] shrink-0 flex-col border-r border-line bg-bar max-md:w-full ${openOnPhone ? "max-md:hidden" : ""}`}
      >
        <div className="flex flex-col gap-3 px-4 pt-5 pb-3">
          <h1 className="text-xl font-bold">Discussioni</h1>
          <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-field px-3 text-faint">
            <IconSearch size={16} />
            <span className="sr-only">Cerca un canale</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca un canale"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
            />
          </label>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto px-2 pb-4">
          <h2 className="px-2 pt-2 pb-2 text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">
            Stanze vocali
          </h2>
          <div className="flex gap-2 px-2 pb-3">
            {voiceRooms.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={room?.id === v.id}
                onClick={() => voice.open(v.id)}
                className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl border p-3 text-left ${
                  room?.id === v.id ? "border-success/60 bg-success/10" : "border-line bg-card hover:border-accent/40"
                }`}
              >
                <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold">
                  <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                  <span className="truncate">{v.name}</span>
                </span>
                <span className="flex items-center">
                  {(DEMO_ROOM_PEOPLE[v.id] ?? []).slice(0, 2).map(([i, c], k) => (
                    <span
                      key={i}
                      className={`flex size-6 items-center justify-center rounded-full border-2 border-card text-[0.5625rem] font-bold ${k ? "-ml-1.5" : ""}`}
                      style={{ background: c }}
                    >
                      {i}
                    </span>
                  ))}
                  <span className="ml-1.5 text-[0.75rem] whitespace-nowrap text-faint">
                    {room?.id === v.id ? "Sei dentro" : `${v.people} dentro`}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {roomBar && <div className="mx-2 mb-3 overflow-hidden rounded-xl">{roomBar}</div>}

          <h2 className="px-2 pt-2 pb-1 text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">
            Canali
          </h2>
          {shown.map((c) => {
            const on = c.id === channelId;
            const p = previews[c.id];
            return (
              <button
                key={c.id}
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  setChannelId(c.id);
                  setOpenOnPhone(true);
                }}
                className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left ${
                  on ? "bg-accent/15 md:ring-1 md:ring-accent/30" : "hover:bg-white/5"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-lg font-semibold ${
                    on ? "bg-accent/30 text-white" : "bg-raised text-muted"
                  }`}
                >
                  #
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-[0.9375rem] ${c.unread ? "font-bold text-white" : "font-medium"}`}>
                      {c.id}
                    </span>
                    {p && <span className="shrink-0 text-[0.6875rem] text-faint">{p.time}</span>}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[0.8125rem] ${c.unread ? "text-ink-soft" : "text-faint"}`}>
                      {p ? `${p.who}: ${p.text}` : c.topic}
                    </span>
                    {c.unread > 0 && (
                      <span className="min-w-5 shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-center text-[0.6875rem] font-bold text-white">
                        {c.unread}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Conversazione */}
      <main className={`flex min-h-0 min-w-0 flex-1 flex-col ${openOnPhone ? "" : "max-md:hidden"}`}>
        <header className="flex min-h-16 items-center gap-3 border-b border-line px-6 py-2.5 max-md:px-3">
          <button
            type="button"
            aria-label="Torna ai canali"
            onClick={() => setOpenOnPhone(false)}
            className="flex size-10 items-center justify-center rounded-lg hover:bg-white/10 md:hidden"
          >
            <IconArrowLeft size={20} />
          </button>
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/30 text-lg font-semibold"
          >
            #
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="truncate text-[1rem] font-bold">{channel.id}</h2>
            <span className="truncate text-[0.8125rem] text-faint">
              <span className="text-success">● 42 online</span> · 1.284 membri · {channel.topic}
            </span>
          </div>
          <button
            type="button"
            aria-label="Cerca nella conversazione"
            className="flex size-10 items-center justify-center rounded-lg text-muted hover:bg-white/10"
          >
            <IconSearch size={18} />
          </button>
        </header>
        {roomBar && <div className="md:hidden">{roomBar}</div>}

        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-6 py-5 max-md:px-3" aria-live="polite">
          <div className="flex-1" />
          <div className="my-3 flex items-center gap-3 text-[0.75rem] font-semibold text-faint">
            <span className="h-px flex-1 bg-line" />
            Oggi
            <span className="h-px flex-1 bg-line" />
          </div>
          {messages.length === 0 && (
            <p className="text-center text-sm text-faint">Nessun messaggio in #{channel.id}. Scrivi il primo.</p>
          )}
          {messages.map((m) => {
            const mine = m.author === currentUser.name;
            const reactions = reacts[m.id] ?? [];
            return (
              <SwipeToDelete
                key={m.id}
                enabled={mine}
                onDelete={() => setByChannel((b) => ({ ...b, [channelId]: messages.filter((x) => x.id !== m.id) }))}
                className="group relative flex gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.03]"
              >
                <Dot initials={m.initials} color={m.color} size="size-10" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[0.9375rem] font-bold">{m.author}</span>
                    {mine && (
                      <span className="rounded bg-accent/20 px-1.5 text-[0.6875rem] font-semibold text-accent-soft">
                        tu
                      </span>
                    )}
                    <span className="text-[0.75rem] text-faint">{m.time}</span>
                  </div>
                  {m.text && <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-[#e3e6ec]">{m.text}</p>}
                  {files[m.id] && <LocalAttachmentView pending={files[m.id]} />}
                  {m.reel && (
                    <Link
                      href="/player"
                      className="group/reel mt-1 flex w-full max-w-[22.5rem] flex-col overflow-hidden rounded-xl border border-white/10 bg-card hover:border-accent/40"
                    >
                      <span className="relative block aspect-video bg-[radial-gradient(ellipse_at_40%_65%,#a4473a_0%,#4a1c1a_45%,#1c1214_100%)]">
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex size-12 items-center justify-center rounded-full bg-black/45 backdrop-blur group-hover/reel:bg-accent">
                            <IconPlay size={18} />
                          </span>
                        </span>
                        <span className="absolute right-2 bottom-2 rounded bg-black/60 px-1.5 text-xs font-semibold">
                          {m.reel.duration}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 px-3 py-2.5">
                        <IconFilm size={16} className="text-accent-soft" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-[0.875rem] font-bold">{m.reel.title}</span>
                          <span className="text-[0.75rem] text-faint">{m.reel.meta}</span>
                        </span>
                      </span>
                    </Link>
                  )}
                  <ReactionsRow
                    reactions={reactions}
                    pickerOpen={pickerFor === m.id}
                    onToggle={(e) => toggle(m.id, e)}
                    onPicker={() => setPickerFor((x) => (x === m.id ? null : m.id))}
                  />
                </div>
                {/* Azioni rapide: al passaggio del mouse su PC, sempre visibili in piccolo sul telefono */}
                <div className="absolute -top-3 right-3 hidden items-center gap-0.5 rounded-lg border border-line-strong bg-raised p-0.5 shadow-lg group-hover:flex [@media(hover:none)]:!hidden">
                  <QuickReactions onPick={(e) => toggle(m.id, e)} />
                  <button
                    type="button"
                    onClick={() => setDraft(`@${m.author} `)}
                    className="h-8 rounded-md px-2 text-[0.8125rem] text-muted hover:bg-white/10"
                  >
                    Rispondi
                  </button>
                </div>
              </SwipeToDelete>
            );
          })}
        </div>

        <form
          className="px-6 pt-2 pb-5 max-md:px-3 max-md:pb-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {notice && <p className="pb-2 text-[0.8125rem] text-muted">{notice}</p>}
          {pending && <PendingAttachment pending={pending} progress={null} onRemove={() => setPending(null)} />}
          {/* Nella demo il vocale si registra ma non viene inviato. */}
          <VoiceComposer onRecorded={() => {}} sending={false} ready={!!draft.trim() || !!pending}>
            <ComposerExtras
              myReels={null}
              onFile={(f) => {
                setNotice(null);
                setPending(f);
              }}
              onEmoji={(e) => setDraft((d) => d + e)}
              onError={setNotice}
            />
            <label className="flex min-w-0 flex-1">
              <span className="sr-only">Messaggio</span>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Scrivi in #${channel.id}`}
                className="min-h-10 min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-faint"
              />
            </label>
          </VoiceComposer>
        </form>
      </main>

      {/* Info canale, solo su schermi larghi */}
      <aside className="flex w-[16.25rem] shrink-0 flex-col gap-6 border-l border-line px-5 py-5 max-xl:hidden">
        <section className="flex flex-col gap-1.5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Informazioni</h3>
          <p className="text-[0.875rem] leading-relaxed text-ink-soft">{channel.topic}</p>
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Online ora · 42</h3>
          {online.map(([name, i, c]) => (
            <div key={name} className="flex items-center gap-2.5">
              <span className="relative">
                <Dot initials={i} color={c} size="size-8" />
                <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-canvas bg-success" />
              </span>
              <span className="truncate text-[0.875rem]">{name}</span>
            </div>
          ))}
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.1em] text-faint uppercase">Reel condivisi</h3>
          {initialMessages
            .filter((m) => m.reel)
            .map((m) => (
              <Link key={m.id} href="/player" className="flex items-center gap-2.5 rounded-lg hover:bg-white/5">
                <span className="h-10 w-16 shrink-0 rounded-md bg-[radial-gradient(ellipse_at_40%_65%,#a4473a_0%,#4a1c1a_45%,#1c1214_100%)]" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[0.8125rem] font-semibold">{m.reel!.title}</span>
                  <span className="text-[0.75rem] text-faint">{m.author}</span>
                </span>
              </Link>
            ))}
        </section>
      </aside>
    </div>
  );
}

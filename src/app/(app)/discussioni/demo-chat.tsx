"use client";

import Link from "next/link";
import { useState } from "react";
import { IconMic, IconPlay, IconPlus, IconThumb } from "@/components/icons";
import { channels, currentUser, initialMessages, voiceRooms, type Message } from "@/lib/data";

export function DemoChat() {
  const [channelId, setChannelId] = useState("feedback-showreel");
  const [byChannel, setByChannel] = useState<Record<string, Message[]>>({ "feedback-showreel": initialMessages });
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState("");

  const channel = channels.find((c) => c.id === channelId)!;
  const messages = byChannel[channelId] ?? [];

  const send = () => {
    const text = draft.trim();
    if (!text) return;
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
    setDraft("");
  };

  return (
    <div className="flex min-h-screen flex-1 flex-wrap max-md:min-h-0">
      <nav
        aria-label="Canali"
        className="bg-nav flex min-w-[220px] flex-[0_1_264px] flex-col gap-1 border-l border-white/10 px-3 py-5.5 max-md:flex-[1_1_100%]"
      >
        <h1 className="px-3 pt-1 pb-2.5 text-[13px] tracking-[0.08em] text-nav-muted uppercase">Canali</h1>
        {channels.map((c) => {
          const on = c.id === channelId;
          return (
            <button
              key={c.id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => setChannelId(c.id)}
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
              {c.unread > 0 && (
                <span className="min-w-5 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                  {c.unread}
                </span>
              )}
            </button>
          );
        })}
        <h2 className="px-3 pt-5.5 pb-2.5 text-[13px] tracking-[0.08em] text-nav-muted uppercase">Vocali</h2>
        {voiceRooms.map((v) => (
          <button
            key={v.id}
            type="button"
            className="flex min-h-11 items-center gap-3 rounded-[9px] border-l-[3px] border-transparent px-3 text-left text-[15px] font-medium text-nav-text hover:bg-white/[0.06]"
          >
            <IconMic size={17} className="text-nav-muted" />
            <span className="flex-1">{v.name}</span>
            <span className="text-[13px] text-nav-muted" aria-label={`${v.people} persone`}>
              {v.people}
            </span>
          </button>
        ))}
      </nav>

      <main className="flex min-h-screen min-w-0 flex-[999_1_480px] flex-col max-md:min-h-[70vh]">
        <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-line px-7 py-3 max-md:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3.5">
            <span aria-hidden="true" className="text-[22px] text-muted">
              #
            </span>
            <h2 className="text-[17px] font-bold">{channel.id}</h2>
            <span className="text-[15px] text-faint">· {channel.topic}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex">
              {[
                ["ML", "#9c5468"],
                ["AB", "#3e7f6a"],
                ["LM", "#8c7448"],
              ].map(([i, c], k) => (
                <span
                  key={i}
                  className={`flex size-8 items-center justify-center rounded-full border-2 border-canvas text-[11px] font-bold ${k ? "-ml-2" : ""}`}
                  style={{ background: c }}
                >
                  {i}
                </span>
              ))}
            </div>
            <span className="text-[15px] text-faint">1.284 membri</span>
          </div>
        </header>

        <div
          className="flex flex-1 flex-col justify-end gap-5.5 overflow-y-auto px-7 py-5.5 max-md:px-4"
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <p className="text-center text-sm text-faint">Nessun messaggio in #{channel.id}. Scrivi il primo.</p>
          ) : (
            <div className="text-center text-[13px] text-faint">Oggi</div>
          )}
          {messages.map((m) => {
            const isLiked = !!liked[m.id];
            return (
              <article key={m.id} className="flex gap-3.5">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white"
                  style={{ background: m.color }}
                >
                  {m.initials}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[15px] font-bold">{m.author}</span>
                    <span className="text-[13px] text-faint">{m.time}</span>
                  </div>
                  <p className="text-[15px] leading-relaxed text-[#e3e6ec]">{m.text}</p>
                  {m.reel && (
                    <div className="flex max-w-[420px] flex-wrap items-start gap-3.5 rounded-xl border border-white/10 bg-card p-2.5">
                      <div className="relative h-[78px] w-[140px] shrink-0 rounded-lg bg-[radial-gradient(ellipse_at_40%_65%,#a4473a_0%,#4a1c1a_45%,#1c1214_100%)]">
                        <span className="absolute right-2 bottom-1.5 text-xs font-semibold">{m.reel.duration}</span>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-[15px] font-bold">{m.reel.title}</span>
                        <span className="text-[13px] text-faint">{m.reel.meta}</span>
                        <Link
                          href="/player"
                          className="mt-1.5 inline-flex min-h-9 items-center gap-2 self-start rounded-md border border-line-strong bg-raised px-3.5 text-sm font-medium"
                        >
                          <IconPlay size={12} /> Riproduci
                        </Link>
                      </div>
                    </div>
                  )}
                  {m.likes !== undefined && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-pressed={isLiked}
                        onClick={() => setLiked((l) => ({ ...l, [m.id]: !l[m.id] }))}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] ${
                          isLiked ? "border-accent bg-accent/20" : "border-line-strong"
                        }`}
                      >
                        <IconThumb size={14} className="text-warning" />
                        {m.likes + (isLiked ? 1 : 0)}
                        <span className="sr-only">mi piace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft(`@${m.author} `)}
                        className="min-h-8 rounded-md border border-line-strong px-3 text-[13px] text-muted"
                      >
                        Rispondi
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <form
          className="px-7 pt-2 pb-6 max-md:px-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="flex min-h-[52px] items-center gap-3.5 rounded-[10px] border border-line-strong bg-bar pr-3 pl-4.5">
            <IconPlus size={16} className="text-faint" />
            <span className="sr-only">Messaggio</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Scrivi in #${channel.id}`}
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
            />
            <kbd className="rounded-[5px] border border-white/20 px-1.5 py-0.5 font-sans text-[11px] text-faint">
              Invio
            </kbd>
          </label>
        </form>
      </main>
    </div>
  );
}

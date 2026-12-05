"use client";

import { useRef, useState, type PointerEvent } from "react";
import { Button, ButtonLink, PageTitle } from "@/components/ui";
import { ZoomControls } from "@/components/zoom-controls";
import { useBoardZoom } from "@/lib/board-zoom";
import { IconCursor, IconFilm, IconNote, IconPen, IconText } from "@/components/icons";

type Note = { id: number; x: number; y: number; text: string; color: string };

const tools = [
  { id: "select", label: "Seleziona", icon: IconCursor },
  { id: "note", label: "Nota adesiva", icon: IconNote },
  { id: "text", label: "Testo", icon: IconText },
  { id: "pen", label: "Disegna", icon: IconPen },
  { id: "clip", label: "Inserisci clip", icon: IconFilm },
] as const;

const BOARD_W = 1400;
const BOARD_H = 900;

const colors = ["#f2d27a", "#a9d8f5", "#c9f0d3", "#f5c2d0"];
const people = [
  { name: "Giulia Rinaldi", initials: "GR", color: "#5c6478" },
  { name: "Chiara Moretti", initials: "CM", color: "#b5543f" },
  { name: "Paolo Marini", initials: "PM", color: "#2f6b45" },
];
const sequence = [
  ["Apertura", "#2e5a7a", "#9cc3d9"],
  ["Cliente A", "#5a3a2a", "#c58a5a"],
  ["Backstage", "#3a1e4f", "#c1527a"],
  ["Cliente B", "#20402a", "#7bb36a"],
  ["Logo", "#1a2a52", "#2e5bc9"],
];

export function DemoCoworking() {
  const [tool, setTool] = useState<(typeof tools)[number]["id"]>("select");
  const [notes, setNotes] = useState<Note[]>([
    { id: 1, x: 96, y: 110, text: "Aprire con il cliente più riconoscibile, non col più recente.", color: colors[0] },
    { id: 2, x: 322, y: 122, text: "Tono: caldo, ritmo medio. Niente dubstep.", color: colors[1] },
    { id: 3, x: 96, y: 258, text: "Chiudere col logo animato e il sito.", color: colors[2] },
  ]);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const { scroller, scale, sizer, content, isPinching, zoomIn, zoomOut, reset } = useBoardZoom(BOARD_W, BOARD_H);

  const local = (e: PointerEvent) => {
    const r = board.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  return (
    <main className="flex flex-1 flex-col gap-4 px-6 py-5 max-md:px-4">
      <PageTitle eyebrow={`Lavagna del brief · ${people.length} persone online`} title="Reel di studio Lumen">
        <div className="flex items-center">
          {people.map((p, i) => (
            <span
              key={p.initials}
              title={p.name}
              className={`flex size-9 items-center justify-center rounded-full border-2 border-canvas text-xs font-bold ${i ? "-ml-2" : ""}`}
              style={{ background: p.color }}
            >
              {p.initials}
            </span>
          ))}
        </div>
        <Button>Invita</Button>
        <ButtonLink href="/editor" variant="primary">
          Apri nell&apos;Editor
        </ButtonLink>
      </PageTitle>

      <div className="relative min-h-[38.75rem] flex-1 overflow-hidden rounded-2xl border border-line bg-[#1a1d23] max-md:h-[70vh] max-md:min-h-0">
        <div ref={scroller} className="absolute inset-0 overflow-auto overscroll-contain">
          <div style={sizer}>
            <div
              ref={board}
              className={`relative bg-[radial-gradient(rgb(255_255_255/0.09)_1px,transparent_1px)] bg-[size:1.375rem_1.375rem] ${
                tool === "note" ? "cursor-copy" : ""
              }`}
              style={content}
              onPointerDown={(e) => {
                if (tool !== "note" || e.target !== e.currentTarget || isPinching()) return;
                const { x, y } = local(e);
                setNotes((n) => [
                  ...n,
                  {
                    id: Math.max(0, ...n.map((m) => m.id)) + 1,
                    x: x - 100,
                    y: y - 30,
                    text: "Nuova nota",
                    color: colors[n.length % colors.length],
                  },
                ]);
                setTool("select");
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const { x, y } = local(e);
                const d = drag.current;
                setNotes((n) => n.map((m) => (m.id === d.id ? { ...m, x: x - d.dx, y: y - d.dy } : m)));
              }}
              onPointerUp={() => (drag.current = null)}
            >
              <div className="pointer-events-none absolute top-8 left-24 flex flex-col gap-1.5">
                <h2 className="text-xl font-bold">Brief · reel di studio 2026</h2>
                <span className="text-[0.8125rem] text-faint">Durata 90 s · consegna venerdì</span>
              </div>

              {notes.map((n, i) => (
                <textarea
                  key={n.id}
                  aria-label={`Nota ${i + 1}`}
                  value={n.text}
                  onChange={(e) => setNotes((s) => s.map((m) => (m.id === n.id ? { ...m, text: e.target.value } : m)))}
                  onPointerDown={(e) => {
                    if (tool !== "select" || e.button !== 0 || !e.altKey) return;
                    const { x, y } = local(e);
                    drag.current = { id: n.id, dx: x - n.x, dy: y - n.y };
                  }}
                  className="absolute h-28 w-[12.5rem] resize-none rounded-md p-3.5 text-sm leading-snug font-semibold text-[#1b1d22] shadow-lg outline-none"
                  style={{ left: n.x, top: n.y, background: n.color, rotate: `${((n.id % 3) - 1) * 1.2}deg` }}
                />
              ))}

              <div className="absolute top-26 right-10 left-[36.25rem] flex max-w-[35rem] flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4.5 backdrop-blur">
                <span className="text-xs font-bold tracking-[0.08em] text-faint uppercase">Sequenza proposta</span>
                <div className="flex flex-wrap gap-2">
                  {sequence.map(([label, a, b]) => (
                    <div key={label} className="flex w-[5.75rem] flex-col gap-1.5">
                      <div
                        className="h-[3.375rem] rounded-lg"
                        style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
                      />
                      <span className="text-[0.6875rem] font-medium text-ink-soft">{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="absolute top-[18.75rem] left-[36.25rem] flex w-[17.5rem] flex-col gap-1.5 rounded-xl border border-accent/35 bg-navy-900/90 px-4 py-3.5">
                <span className="text-xs font-bold text-accent-soft">Paolo Marini · commento a 0:24</span>
                <span className="text-sm leading-normal">
                  Qui serve una pausa: due secondi di nero prima del cambio di musica.
                </span>
              </div>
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

        <p className="pointer-events-none absolute right-4 bottom-3 max-md:hidden text-xs text-faint">
          Strumento Nota: clicca sulla lavagna per aggiungerne una · Alt + trascina per spostarla
        </p>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Card, PageTitle, Segmented } from "@/components/ui";
import { thumb } from "@/lib/data";
import { formatTime, useReel } from "@/lib/reel-store";

const formats = [
  { id: "16:9", label: "Orizzontale", hint: "16:9 · portfolio", w: 56, h: 32 },
  { id: "9:16", label: "Verticale", hint: "9:16 · Reels, TikTok", w: 22, h: 40 },
  { id: "1:1", label: "Quadrato", hint: "1:1 · feed", w: 36, h: 36 },
  { id: "2.39:1", label: "Cinema", hint: "2.39:1 · festival", w: 60, h: 25 },
];

const socials = [
  { id: "youtube", name: "YouTube", account: "@giuliarinaldi.video" },
  { id: "instagram", name: "Instagram", account: "Non collegato" },
  { id: "vimeo", name: "Vimeo", account: "giuliarinaldi" },
  { id: "linkedin", name: "LinkedIn", account: "Giulia Rinaldi" },
];

type Quality = "720p" | "1080p" | "4K";

export function Esporta() {
  const { reel, version, projectName } = useReel();
  const [format, setFormat] = useState(formats[0].id);
  const [quality, setQuality] = useState<Quality>("1080p");
  const [publish, setPublish] = useState<Record<string, boolean>>({ youtube: true, vimeo: true });
  const [progress, setProgress] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (progress === null || progress >= 100) return;
    const t = setTimeout(() => setProgress((p) => Math.min(100, (p ?? 0) + 8)), 250);
    return () => clearTimeout(t);
  }, [progress]);

  const total = reel.reduce((t, c) => t + c.seconds, 0);
  const fmt = formats.find((f) => f.id === format)!;
  const on = socials.filter((s) => publish[s.id]).map((s) => s.name);

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow={`${projectName} · v${version} · ${formatTime(total)}`} title="Esporta e pubblica" />
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Formato</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
              {formats.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={f.id === format}
                  onClick={() => setFormat(f.id)}
                  className={`flex min-h-[120px] flex-col items-start gap-2.5 rounded-xl border-2 bg-card p-4 text-left ${
                    f.id === format ? "border-accent" : "border-transparent"
                  }`}
                >
                  <span
                    className="rounded-[5px] border-2 border-accent-soft bg-accent/15"
                    style={{ width: f.w, height: f.h }}
                  />
                  <span className="text-sm font-semibold">{f.label}</span>
                  <span className="text-xs text-faint">{f.hint}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Qualità</h2>
            <Segmented<Quality>
              label="Qualità"
              value={quality}
              onChange={setQuality}
              className="self-start"
              options={[
                { value: "720p", label: "720p" },
                { value: "1080p", label: "1080p" },
                { value: "4K", label: "4K" },
              ]}
            />
            {quality === "4K" && (
              <p className="text-[13px] text-[#f2c99a]">
                Il 4K è incluso nel piano Pro.{" "}
                <Link href="/abbonamento" className="text-accent-soft underline">
                  Vedi i piani
                </Link>
              </p>
            )}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Pubblica su</h2>
            {socials.map((s) => (
              <label
                key={s.id}
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-line bg-card px-4"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">{s.name}</span>
                  <span className="text-xs text-faint">{s.account}</span>
                </span>
                <input
                  type="checkbox"
                  checked={!!publish[s.id]}
                  onChange={() => setPublish((p) => ({ ...p, [s.id]: !p[s.id] }))}
                  className="size-5 accent-accent-strong"
                />
              </label>
            ))}
          </section>
        </div>

        <Card className="flex min-w-0 max-w-[380px] flex-[1_1_320px] flex-col gap-4 p-5">
          <div className="h-44 rounded-lg" style={{ background: reel[0] ? thumb(reel[0]) : undefined }} />
          <h2 className="text-[17px] font-semibold">Riepilogo</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
            <dt className="text-faint">Formato</dt>
            <dd className="text-right font-medium">
              {fmt.label} {fmt.id}
            </dd>
            <dt className="text-faint">Qualità</dt>
            <dd className="text-right font-medium">{quality}</dd>
            <dt className="text-faint">Watermark</dt>
            <dd className="text-right font-medium">No (Pro)</dd>
            <dt className="text-faint">Pubblicazione</dt>
            <dd className="text-right font-medium">{on.length ? on.join(", ") : "Solo download"}</dd>
          </dl>
          <Button
            variant="primary"
            disabled={progress !== null && progress < 100}
            onClick={() => setProgress(0)}
          >
            {progress === null ? "Esporta MP4" : progress < 100 ? "Esportazione in corso…" : "Esporta di nuovo"}
          </Button>
          {progress !== null && (
            <div className="flex flex-col gap-1.5" aria-live="polite">
              <div className="h-1.5 rounded-full bg-white/10">
                <div className="h-1.5 rounded-full bg-success transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs text-muted">
                {progress < 100 ? `Rendering ${progress}%` : "Pronto: il file è nei download"}
              </span>
            </div>
          )}
          <Button
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard?.writeText(`${location.origin}/player`);
              setCopied(true);
            }}
          >
            {copied ? "Link copiato" : "Copia link condivisibile"}
          </Button>
        </Card>
      </div>
    </main>
  );
}

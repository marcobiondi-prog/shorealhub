"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PlanNotice } from "@/components/plan-notice";
import { Button, Card, PageTitle, Segmented } from "@/components/ui";
import { formatTime, useReel } from "@/lib/reel-store";
import { segmentFilter } from "@/lib/segments";
import { outputSize, renderReel, type ExportProgress, type Quality } from "@/lib/export";
import { useMe } from "@/lib/me";
import { PLAN_NAMES, limitsOf, planOf, qualityAllowed } from "@/lib/plans";
import { signedUrls } from "@/lib/supabase/clips";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { ExportUsage } from "@/lib/supabase/types";
import { reelTimes } from "@/lib/transitions";
import { formatInfo, useReelFormat } from "@/lib/reel-format";
import { ExportPreview } from "./export-preview";
import { PublishPanel, type ExportedFile } from "./publish-panel";

const socials = [
  { id: "youtube", name: "YouTube", account: "@giuliarinaldi.video" },
  { id: "instagram", name: "Instagram", account: "Non collegato" },
  { id: "vimeo", name: "Vimeo", account: "giuliarinaldi" },
  { id: "linkedin", name: "LinkedIn", account: "Giulia Rinaldi" },
];

type Done = { url: string; name: string; size: number; info: string; file: ExportedFile };

const phaseLabel: Record<ExportProgress["phase"], string> = {
  preparazione: "Preparazione delle clip",
  rendering: "Rendering",
  finalizzazione: "Scrittura del file",
};

export function Esporta() {
  const {
    reel,
    version,
    projectName,
    projectId,
    mode,
    transitions,
    titles,
    music,
    texts,
    overlays,
    audios,
    shapes,
    allClips,
    saveToHistory,
  } = useReel();
  const live = mode === "live";
  const { me } = useMe();
  const limits = limitsOf(me?.plan);
  const planName = PLAN_NAMES[planOf(me?.plan)];
  const [format, setFormat] = useReelFormat(projectId);
  const [chosenQuality, setQuality] = useState<Quality | null>(null);
  // Finché non si sceglie, la qualità proposta è 1080p o il massimo consentito dal piano.
  const quality: Quality = chosenQuality ?? (!live || qualityAllowed(me?.plan, "1080p") ? "1080p" : limits.maxQuality);
  const allowed = !live || qualityAllowed(me?.plan, quality);
  const [usage, setUsage] = useState<ExportUsage | null>(null);
  const [publish, setPublish] = useState<Record<string, boolean>>({
    youtube: true,
    vimeo: true,
  });
  const [progress, setProgress] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [phase, setPhase] = useState<ExportProgress | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const running = progress !== null && progress < 100;

  // Il file esportato resta in memoria finché la pagina è aperta.
  useEffect(() => () => void (done && URL.revokeObjectURL(done.url)), [done]);
  useEffect(() => () => abort.current?.abort(), []);

  // Showreel esportati questo mese, per mostrare quanti ne restano.
  const plan = me?.plan;
  useEffect(() => {
    const supabase = live ? getBrowserSupabase() : null;
    if (!supabase) return;
    let off = false;
    supabase.rpc("export_usage").then(({ data }) => {
      if (!off && data) setUsage(data);
    });
    return () => {
      off = true;
    };
  }, [live, plan]);

  const fileName = `${projectName}-v${version}`.normalize("NFKD").replace(/[^\w.-]+/g, "_");

  const exportLive = async () => {
    const withVideo = reel.filter((c) => !!c.storagePath);
    // Overlay: solo quelli con una clip caricata.
    const overlayClips = overlays.flatMap((l) => {
      const path = allClips.find((c) => c.id === l.clipId)?.storagePath;
      return path ? [{ layer: l, path }] : [];
    });
    const paths = [
      ...new Set([
        ...withVideo.map((c) => c.storagePath!),
        ...overlayClips.map((o) => o.path),
        ...audios.map((l) => l.path),
      ]),
    ];
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError(null);
    setPlanError(null);
    setDone(null);
    setProgress(0);
    try {
      // Il database controlla piano e quota mensile prima di ogni nuovo showreel.
      const supabase = getBrowserSupabase();
      if (supabase && projectId) {
        const { data, error: e } = await supabase.rpc("start_export", {
          p_project: projectId,
          p_version: version,
          p_quality: quality,
        });
        if (e) throw Object.assign(new Error(e.message), { name: e.hint === "piano" ? "PlanError" : "Error" });
        setUsage(data);
      }
      const urls = await signedUrls(paths);
      const result = await renderReel({
        clips: withVideo
          .filter((c) => urls[c.storagePath!])
          .map((c) => ({
            url: urls[c.storagePath!],
            in: c.seg.in,
            out: c.seg.out,
            speed: c.seg.speed,
            volume: c.seg.volume,
            filter: segmentFilter(c.seg),
            anim: c.seg.anim,
            fx: c.seg.fx,
          })),
        transitions: withVideo.map((c) => transitions[c.id] ?? "taglio"),
        titles,
        texts,
        shapes,
        overlays: overlayClips.filter((o) => urls[o.path]).map((o) => ({ layer: o.layer, url: urls[o.path] })),
        audios: audios.filter((l) => urls[l.path]).map((l) => ({ layer: l, url: urls[l.path] })),
        music: music?.url ? { url: music.url, volume: music.volume } : null,
        aspect: format,
        quality,
        signal: ctrl.signal,
        onProgress: (p) => {
          setPhase(p);
          setProgress(Math.min(99, Math.round(p.ratio * 100)));
        },
      });
      const url = URL.createObjectURL(result.blob);
      const name = `${fileName}.${result.extension.replace(/^\./, "")}`;
      setDone({
        url,
        name,
        size: result.blob.size,
        info: `${result.width}×${result.height} · ${result.codec}`,
        file: {
          blob: result.blob,
          name,
          extension: result.extension,
          width: result.width,
          height: result.height,
          duration: result.duration,
        },
      });
      void saveToHistory("esportato", undefined, format);
      setProgress(100);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
    } catch (e) {
      setProgress(null);
      if ((e as Error).name === "PlanError") setPlanError((e as Error).message);
      else if ((e as Error).name !== "AbortError") setError((e as Error).message || String(e));
    } finally {
      setPhase(null);
      abort.current = null;
    }
  };

  // In modalità demo l'esportazione è simulata.
  useEffect(() => {
    if (live || progress === null || progress >= 100) return;
    const t = setTimeout(() => setProgress((p) => Math.min(100, (p ?? 0) + 8)), 250);
    return () => clearTimeout(t);
  }, [live, progress]);

  const total = Math.round(
    reelTimes(
      reel.map((c) => c.seconds),
      reel.map((c) => transitions[c.id] ?? "taglio"),
    ).total,
  );
  const fmt = formatInfo(format);
  const size = outputSize(format, quality);
  const on = socials.filter((s) => publish[s.id]).map((s) => s.name);

  return (
    <main className="flex flex-col gap-6 px-8 py-7 max-md:px-4">
      <PageTitle eyebrow={`${projectName} · v${version} · ${formatTime(total)}`} title="Esporta e pubblica" />
      <div
        data-export-grid
        className="grid grid-cols-[minmax(0,1fr)_minmax(320px,400px)] items-start gap-6 max-lg:grid-cols-1 max-md:gap-5"
      >
        {/* Anteprima sempre in vista: resta ferma in alto mentre si scorrono qualità e pubblicazione. */}
        <div className="sticky top-4 z-20 max-md:top-[calc(3.5rem+env(safe-area-inset-top))] max-md:-mx-4 max-md:bg-canvas max-md:px-4 max-md:pt-2 max-md:pb-3 max-md:shadow-[0_10px_16px_-12px_rgb(0_0_0/0.8)]">
          <ExportPreview format={format} onFormat={setFormat} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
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
            {live && !allowed && (
              <PlanNotice>
                Il piano {planName} esporta al massimo in {limits.maxQuality}.
              </PlanNotice>
            )}
            {quality === "4K" && !live && (
              <p className="text-[13px] text-[#f2c99a]">
                Il 4K è incluso nel piano Pro.{" "}
                <Link href="/abbonamento" className="text-accent-soft underline">
                  Vedi i piani
                </Link>
              </p>
            )}
          </section>
          <Card className="flex min-w-0 flex-col gap-4 p-5">
            <h2 className="text-[17px] font-semibold">Riepilogo</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-faint">Formato</dt>
              <dd className="text-right font-medium">
                {fmt.label} {fmt.id}
              </dd>
              <dt className="text-faint">Qualità</dt>
              <dd className="text-right font-medium">
                {quality} · {size.width}×{size.height}
              </dd>
              <dt className="text-faint">Durata</dt>
              <dd className="text-right font-medium">{formatTime(total)}</dd>
              {!live && (
                <>
                  <dt className="text-faint">Pubblicazione</dt>
                  <dd className="text-right font-medium">{on.length ? on.join(", ") : "Solo download"}</dd>
                </>
              )}
            </dl>
            {running && live ? (
              <Button variant="secondary" onClick={() => abort.current?.abort()}>
                Annulla
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={reel.length === 0 || !allowed}
                onClick={() => (live ? void exportLive() : setProgress(0))}
              >
                {progress === null ? "Esporta MP4" : "Esporta di nuovo"}
              </Button>
            )}
            {live && usage && usage.limit !== null && (
              <span className="text-xs text-muted">
                Showreel esportati questo mese: {usage.used} di {usage.limit} (piano {planName}). Riesportare la stessa
                versione non ne consuma un altro.
              </span>
            )}
            {progress !== null && (
              <div className="flex flex-col gap-1.5" aria-live="polite">
                <div className="h-1.5 rounded-full bg-white/10">
                  <div className="h-1.5 rounded-full bg-success transition-[width]" style={{ width: `${progress}%` }} />
                </div>
                <span className="text-xs text-muted">
                  {running
                    ? `${phase ? phaseLabel[phase.phase] : "Rendering"} ${progress}%${
                        phase?.phase === "rendering" ? ` · clip ${phase.clip + 1} di ${reel.length}` : ""
                      }`
                    : done
                      ? `Pronto: ${done.info} · ${(done.size / 1048576).toFixed(1)} MB`
                      : "Pronto: il file è nei download"}
                </span>
                {running && live && (
                  <span className="text-xs text-faint">
                    Tieni aperta questa pagina finché l&apos;esportazione non finisce.
                  </span>
                )}
                {done && (
                  <a href={done.url} download={done.name} className="text-xs font-semibold text-accent-soft underline">
                    Scarica {done.name}
                  </a>
                )}
              </div>
            )}
            {planError && <PlanNotice>{planError}</PlanNotice>}
            {error && (
              <p role="alert" className="text-[13px] text-danger">
                Esportazione non riuscita: {error}
              </p>
            )}
            {!live && (
              <Button
                variant="ghost"
                onClick={async () => {
                  await navigator.clipboard?.writeText(`${location.origin}/player`);
                  setCopied(true);
                }}
              >
                {copied ? "Link copiato" : "Copia link condivisibile"}
              </Button>
            )}
          </Card>
          {live ? (
            <PublishPanel key={done?.url ?? "vuoto"} file={done?.file ?? null} defaultTitle={projectName} />
          ) : (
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
          )}
        </div>
      </div>
    </main>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@/components/ui";
import { IconUpload } from "@/components/icons";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getOrCreateProject, listClips, uploadClip } from "@/lib/supabase/clips";
import type { ClipRow, ProjectRow } from "@/lib/supabase/types";
import { formatTime } from "@/lib/reel-store";

const statusLabel: Record<ClipRow["status"], string> = {
  uploaded: "In attesa di analisi",
  analyzing: "Analisi in corso",
  ready: "Pronta",
  failed: "Errore",
};

/** Pulsante "Carica clip" e elenco delle clip caricate su Supabase. In modalità demo è disattivato. */
export function useClipUpload() {
  const input = useRef<HTMLInputElement>(null);
  const [project, setProject] = useState<ProjectRow | null>(null);
  const [uploaded, setUploaded] = useState<ClipRow[]>([]);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    getOrCreateProject()
      .then(async (p) => {
        const list = await listClips(p.id);
        if (!cancelled) {
          setProject(p);
          setUploaded(list);
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  async function onFiles(files: FileList | null) {
    if (!files?.length || !project) return;
    setError(null);
    setPending(files.length);
    for (const file of Array.from(files)) {
      try {
        const clip = await uploadClip(project, file);
        setUploaded((u) => [...u, clip]);
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
      }
      setPending((n) => n - 1);
    }
    if (input.current) input.current.value = "";
  }

  const button = (
    <>
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-matroska"
        multiple
        hidden
        onChange={(e) => onFiles(e.target.files)}
      />
      <Button
        disabled={!isSupabaseConfigured || !project || pending > 0}
        title={isSupabaseConfigured ? undefined : "Disponibile quando Supabase è configurato"}
        onClick={() => input.current?.click()}
      >
        <IconUpload size={16} />
        {pending > 0 ? `Caricamento (${pending})…` : "Carica clip"}
      </Button>
    </>
  );

  const panel =
    uploaded.length > 0 || error ? (
      <Card className="flex flex-col gap-3 p-4">
        <h2 className="text-sm font-semibold">Clip caricate · {project?.name}</h2>
        {error && (
          <p role="alert" className="text-sm text-[#f5b2a6]">
            {error}
          </p>
        )}
        <ul className="flex flex-col divide-y divide-line text-sm">
          {uploaded.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span className="truncate font-medium">{c.name}</span>
              <span className="flex shrink-0 gap-3 text-faint">
                {c.duration_seconds != null && <span>{formatTime(Math.round(c.duration_seconds))}</span>}
                <span>{statusLabel[c.status]}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    ) : null;

  return { button, panel };
}

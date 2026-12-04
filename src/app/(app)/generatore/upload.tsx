"use client";

import { useRef } from "react";
import { Button } from "@/components/ui";
import { IconUpload } from "@/components/icons";
import { useReel } from "@/lib/reel-store";

const ACCEPT = "video/mp4,video/quicktime,video/webm,video/x-matroska";

/** Pulsante "Carica clip": in modalità demo è disattivato. */
export function UploadButton({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  const input = useRef<HTMLInputElement>(null);
  const { mode, loading, uploading, uploadFiles } = useReel();
  const live = mode === "live";

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) await uploadFiles(files);
        }}
      />
      <Button
        variant={variant}
        disabled={!live || loading || uploading > 0}
        title={live ? undefined : "Disponibile quando Supabase è configurato"}
        onClick={() => input.current?.click()}
      >
        <IconUpload size={16} />
        {uploading > 0 ? `Analisi e caricamento (${uploading})…` : "Carica clip"}
      </Button>
    </>
  );
}

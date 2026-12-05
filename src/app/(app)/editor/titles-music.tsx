"use client";

import { useRef, useState } from "react";
import { Button, Card } from "@/components/ui";
import { IconMusic, IconText, IconTrash, IconUpload } from "@/components/icons";
import { useReel } from "@/lib/reel-store";
import type { Titles } from "@/lib/titles";

const field =
  "min-h-10 rounded-[0.625rem] border border-line-strong bg-field px-3 text-sm text-ink outline-none focus:border-accent";

/** Pannello dell'Editor per i titoli di apertura e chiusura e per la traccia musicale. */
export function TitlesMusic() {
  const { titles, setTitles, music, uploadMusic, removeMusic, setMusicVolume, mode, error } = useReel();
  const live = mode === "live";
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [volume, setVolume] = useState<number | null>(null);

  const text = (key: Exclude<keyof Titles, "enabled">, label: string, max: number, hint?: string) => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input
        key={titles[key]}
        className={field}
        defaultValue={titles[key]}
        maxLength={max}
        placeholder={hint}
        disabled={!titles.enabled}
        onBlur={(e) => {
          if (e.target.value !== titles[key]) void setTitles({ [key]: e.target.value.trim() });
        }}
      />
    </label>
  );

  return (
    <section
      id="titoli-musica"
      aria-label="Titoli e musica"
      className="grid grid-cols-[repeat(auto-fit,minmax(min(18.75rem,100%),1fr))] gap-4 max-md:order-5"
    >
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">
            <IconText size={17} /> Titoli
          </h2>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={titles.enabled}
              onChange={(e) => void setTitles({ enabled: e.target.checked })}
              className="size-4 accent-accent-strong"
            />
            Mostra
          </label>
        </div>
        {text("title", "Nome (apertura e chiusura)", 80)}
        {text("subtitle", "Sottotitolo (apertura)", 120, "Ruolo · città")}
        {text("contacts", "Contatti (chiusura)", 160, "email · sito · @instagram")}
        <span className="text-xs text-faint">
          Compaiono nei primi e negli ultimi 3 secondi, nel Player e nel file esportato. Se lasci un campo vuoto si usa
          il profilo.
        </span>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">
          <IconMusic size={17} /> Musica
        </h2>
        <input
          ref={file}
          type="file"
          accept="audio/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            await uploadMusic(f);
            setBusy(false);
          }}
        />
        {music ? (
          <>
            <div className="flex items-center justify-between gap-3 rounded-lg bg-field px-3 py-2.5 text-sm">
              <span className="truncate font-medium">{music.name}</span>
              <button
                type="button"
                aria-label="Rimuovi la musica"
                onClick={() => void removeMusic()}
                className="text-faint hover:text-danger"
              >
                <IconTrash size={15} />
              </button>
            </div>
            {music.url && <audio src={music.url} controls preload="none" className="h-9 w-full" />}
            <label className="flex flex-col gap-1.5 text-xs text-muted">
              Volume della musica: {Math.round((volume ?? music.volume) * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume ?? music.volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                onPointerUp={() => volume !== null && setMusicVolume(volume)}
                onKeyUp={() => volume !== null && setMusicVolume(volume)}
                className="accent-accent-strong"
              />
            </label>
            <Button className="self-start" disabled={busy} onClick={() => file.current?.click()}>
              {busy ? "Caricamento…" : "Sostituisci"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Aggiungi una traccia: parte con il reel, si mescola all&apos;audio delle clip e sfuma alla fine.
            </p>
            <Button
              className="self-start"
              disabled={!live || busy}
              title={live ? undefined : "Disponibile quando Supabase è configurato"}
              onClick={() => file.current?.click()}
            >
              <IconUpload size={16} /> {busy ? "Caricamento…" : "Carica una traccia"}
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-[0.8125rem] text-danger">
            {error}
          </p>
        )}
        <span className="text-xs text-faint">
          Usa solo musica di cui hai i diritti (tua, licenziata o royalty-free).
        </span>
      </Card>
    </section>
  );
}

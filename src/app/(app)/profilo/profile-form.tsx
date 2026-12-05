"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, PageTitle } from "@/components/ui";
import { Avatar, planLabel, useMe, type Me } from "@/lib/me";
import { HapticsSetting } from "./haptics-setting";
import { DriveSetting } from "./drive-setting";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const field =
  "min-h-11 rounded-[0.625rem] border border-line-strong bg-field px-3.5 text-sm text-ink outline-none focus:border-accent";

export function ProfileForm() {
  const { me, loading, status, reload } = useMe();
  if (loading) return <main className="px-8 py-7 text-muted max-md:px-4">Caricamento del profilo…</main>;
  if (!me)
    return (
      <main className="flex flex-col items-start gap-3 px-8 py-7 max-md:px-4">
        {status === "signed-out" ? (
          <>
            <p className="text-muted">La sessione è scaduta: accedi di nuovo per vedere il tuo profilo.</p>
            <Link
              href="/login?next=/profilo"
              className="inline-flex min-h-11 items-center rounded-[0.625rem] bg-accent px-4 text-sm font-semibold text-white"
            >
              Accedi
            </Link>
          </>
        ) : (
          <>
            <p className="text-muted">Non riesco a caricare il profilo: controlla la connessione.</p>
            <Button onClick={reload}>Riprova</Button>
          </>
        )}
      </main>
    );
  // La chiave azzera il modulo quando il profilo viene ricaricato.
  return <Form key={me.id} me={me} />;
}

function Form({ me }: { me: Me }) {
  const { updateProfile } = useMe();
  const [name, setName] = useState(me.name);
  const [role, setRole] = useState(me.role);
  const [city, setCity] = useState(me.city);
  const [contacts, setContacts] = useState(me.contacts);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  const dirty = name !== me.name || role !== me.role || city !== me.city || contacts !== me.contacts;

  return (
    // Su schermi larghi (computer, tablet orizzontale) due colonne: dati del profilo a sinistra, impostazioni a destra.
    <main className="flex max-w-[112.5rem] flex-col gap-6 px-8 py-7 max-md:px-4 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="lg:col-span-2">
        <PageTitle eyebrow={me.email} title="Profilo" />
      </div>
      <Card className="flex max-w-2xl flex-col gap-5 p-6 lg:max-w-none">
        <div className="flex items-center gap-4">
          <Avatar name={name || me.name} color={me.color} src={me.avatar} size={64} />
          <div className="flex flex-col gap-0.5">
            <span className="text-lg font-semibold">{name || me.name}</span>
            <span className="text-sm text-muted">{planLabel(me.plan)}</span>
          </div>
        </div>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setStatus("saving");
            try {
              await updateProfile({
                display_name: name.trim(),
                role: role.trim(),
                city: city.trim(),
                contacts: contacts.trim(),
              });
              setStatus("saved");
            } catch (err) {
              setError((err as Error).message);
              setStatus("error");
            }
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
            Nome visibile
            <input className={field} value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
              Ruolo
              <input
                className={field}
                value={role}
                maxLength={80}
                placeholder="Videomaker, motion designer…"
                onChange={(e) => setRole(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
              Città
              <input className={field} value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} />
            </label>
          </div>
          <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
            Contatti
            <input
              className={field}
              value={contacts}
              maxLength={160}
              placeholder="email · sito · @instagram"
              aria-describedby="contatti-aiuto"
              onChange={(e) => setContacts(e.target.value)}
            />
          </label>
          <span id="contatti-aiuto" className="-mt-2.5 text-xs text-faint">
            Nome, ruolo, città e contatti sono i testi predefiniti dei titoli del reel.
          </span>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" disabled={!dirty || status === "saving"}>
              {status === "saving" ? "Salvataggio…" : "Salva"}
            </Button>
            {status === "saved" && !dirty && <span className="text-sm text-success">Salvato</span>}
            {status === "error" && (
              <span role="alert" className="text-sm text-danger">
                Non salvato: {error}
              </span>
            )}
          </div>
        </form>
      </Card>
      <div className="flex flex-col gap-6">
        <DriveSetting me={me} demo={!isSupabaseConfigured} />
        <HapticsSetting />
      </div>
    </main>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Segmented } from "@/components/ui";
import { getBrowserSupabase } from "@/lib/supabase/client";

type Mode = "accedi" | "registrati";

const field =
  "min-h-11 rounded-lg border border-line-strong bg-field px-3.5 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent";

/** Accetta solo percorsi interni, per evitare redirect verso altri siti. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const supabase = getBrowserSupabase();

  const [mode, setMode] = useState<Mode>("accedi");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setInfo(null);

    if (mode === "accedi") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) return setError(translate(error.message));
      router.replace(next);
      router.refresh();
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name },
          emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      setBusy(false);
      if (error) return setError(translate(error.message));
      if (data.session) {
        router.replace(next);
        router.refresh();
      } else {
        setInfo(`Ti abbiamo mandato un'email a ${email}: apri il link per confermare l'account.`);
      }
    }
  }

  if (!supabase) {
    return (
      <div className="flex max-w-sm flex-col gap-3 text-center">
        <h1 className="text-2xl font-bold">Accesso non configurato</h1>
        <p className="text-sm text-muted">
          Mancano le variabili <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
          <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>. L&apos;app funziona in modalità demo.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">{mode === "accedi" ? "Bentornato" : "Crea il tuo account"}</h1>
        <p className="text-[15px] text-muted">
          {mode === "accedi" ? "Accedi per continuare sui tuoi reel." : "Ti servono solo email e password."}
        </p>
      </div>
      <Segmented<Mode>
        label="Modalità"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
          setInfo(null);
        }}
        options={[
          { value: "accedi", label: "Accedi" },
          { value: "registrati", label: "Registrati" },
        ]}
      />
      {mode === "registrati" && (
        <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
          Nome
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
        Email
        <input
          className={field}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
        Password
        <input
          className={field}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "accedi" ? "current-password" : "new-password"}
          minLength={8}
          required
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-[#f5b2a6]">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-3.5 py-2.5 text-sm text-[#a6e6c4]">
          {info}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy} className="text-[15px]">
        {busy ? "Attendi…" : mode === "accedi" ? "Accedi" : "Crea account"}
      </Button>
    </form>
  );
}

function translate(message: string) {
  if (/invalid login credentials/i.test(message)) return "Email o password non corretti.";
  if (/email not confirmed/i.test(message)) return "Devi prima confermare l'email: controlla la posta.";
  if (/already registered/i.test(message)) return "Esiste già un account con questa email.";
  if (/password/i.test(message)) return "La password deve avere almeno 8 caratteri.";
  return message;
}

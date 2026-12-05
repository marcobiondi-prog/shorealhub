"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Segmented } from "@/components/ui";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { setupGoogleSignIn } from "@/lib/google/one-tap";

type Mode = "accedi" | "registrati";

const field =
  "min-h-11 rounded-lg border border-line-strong bg-field px-3.5 text-[0.9375rem] text-ink outline-none placeholder:text-faint focus:border-accent";

/** Accetta solo percorsi interni, per evitare redirect verso altri siti. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

export function LoginForm({ googleClientId }: { googleClientId?: string }) {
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
  const [google, setGoogle] = useState(false);
  /** Pulsante e pannello di Google pronti (altrimenti resta il pulsante che apre la pagina di Google). */
  const [panel, setPanel] = useState<Awaited<ReturnType<typeof setupGoogleSignIn>> | null>(null);
  const buttonBox = useRef<HTMLDivElement>(null);

  // Pannello di Google: sul telefono sale dal basso con gli account, nei colori del tema del telefono.
  useEffect(() => {
    if (!google || !googleClientId || !supabase) return;
    let live = true;
    setupGoogleSignIn(googleClientId, async (token, nonce) => {
      setBusy(true);
      setError(null);
      const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce });
      if (error) {
        setBusy(false);
        setError(translate(error.message));
        return;
      }
      router.replace(next);
      router.refresh();
    })
      .then((p) => {
        if (!live) return;
        setPanel(p);
        // Il pannello si propone da solo all'apertura della pagina (Google lo limita se lo chiudi spesso).
        if (!params.get("error")) p.prompt();
      })
      .catch(() => {
        /* script di Google non raggiungibile: resta il pulsante normale */
      });
    return () => {
      live = false;
    };
  }, [google, googleClientId, supabase, router, next, params]);

  useEffect(() => {
    if (panel && buttonBox.current)
      panel.renderButton(buttonBox.current, mode === "accedi" ? "signin_with" : "signup_with");
  }, [panel, mode]);

  useEffect(() => () => panel?.cancel(), [panel]);

  // Il pulsante Google compare solo se il provider è attivo nel progetto Supabase.
  useEffect(() => {
    if (!supabaseUrl || !supabaseKey) return;
    fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey } })
      .then((r) => r.json())
      .then((s: { external?: { google?: boolean } }) => setGoogle(!!s.external?.google))
      .catch(() => {});
  }, []);

  async function withGoogle() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setBusy(false);
      setError(translate(error.message));
    }
  }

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
          Mancano le variabili <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>
          . L&apos;app funziona in modalità demo.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] font-bold tracking-tight">
          {mode === "accedi" ? "Bentornato" : "Crea il tuo account"}
        </h1>
        <p className="text-[0.9375rem] text-muted">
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
          <input
            className={field}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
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
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-[#f5b2a6]"
        >
          {error}
        </p>
      )}
      {info && (
        <p
          role="status"
          className="rounded-lg border border-success/40 bg-success/10 px-3.5 py-2.5 text-sm text-[#a6e6c4]"
        >
          {info}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy} className="text-[0.9375rem]">
        {busy ? "Attendi…" : mode === "accedi" ? "Accedi" : "Crea account"}
      </Button>
      {google && (
        <>
          <div className="flex items-center gap-3 text-xs text-faint">
            <span className="h-px flex-1 bg-line-strong" /> oppure <span className="h-px flex-1 bg-line-strong" />
          </div>
          {/* Pulsante di Google (apre il pannello); finché non è pronto, il pulsante che apre la pagina di Google.
              color-scheme light: altrimenti il riquadro di Google, chiaro dentro una pagina scura, si riempie di bianco. */}
          <div
            ref={buttonBox}
            aria-busy={busy}
            className={`flex min-h-11 w-full items-center justify-center [color-scheme:light] ${panel ? "" : "hidden"} ${busy ? "pointer-events-none opacity-60" : ""}`}
          />
          <button
            type="button"
            onClick={() => void withGoogle()}
            disabled={busy}
            hidden={!!panel}
            className="flex min-h-11 items-center justify-center gap-3 rounded-lg border border-[#8e918f] bg-[#131314] text-[0.9375rem] font-medium text-[#e3e3e3] hover:bg-[#1f1f20] disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#FFC107"
                d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
              />
              <path
                fill="#FF3D00"
                d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
              />
              <path
                fill="#4CAF50"
                d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
              />
              <path
                fill="#1976D2"
                d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
              />
            </svg>
            {mode === "accedi" ? "Accedi con Google" : "Registrati con Google"}
          </button>
        </>
      )}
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

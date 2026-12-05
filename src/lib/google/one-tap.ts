"use client";

/**
 * Accesso con il pannello di Google (Google Identity Services, FedCM): su Android sale dal basso il foglio di
 * sistema con gli account del telefono, nei colori del tema del telefono, senza aprire pagine esterne.
 * Il token che restituisce si passa a Supabase (signInWithIdToken), con un nonce contro i riutilizzi.
 */

type Credential = { credential: string };
type Notification = { isSkippedMoment?: () => boolean; getSkippedReason?: () => string };
type Gis = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
      prompt: (cb?: (n: Notification) => void) => void;
      cancel: () => void;
    };
  };
};

const SRC = "https://accounts.google.com/gsi/client?hl=it";
let loading: Promise<Gis> | null = null;

export function loadGis(): Promise<Gis> {
  loading ??= new Promise<Gis>((resolve, reject) => {
    const w = window as unknown as { google?: Gis };
    if (w.google?.accounts?.id) return resolve(w.google);
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => (w.google?.accounts?.id ? resolve(w.google) : reject(new Error("gis")));
    s.onerror = () => reject(new Error("gis"));
    document.head.appendChild(s);
  }).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

async function sha256(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Prepara il pannello: `onToken(idToken, nonce)` riceve il token da dare a Supabase.
 * Restituisce le funzioni per disegnare il pulsante di Google e per mostrare subito il pannello.
 */
export async function setupGoogleSignIn(clientId: string, onToken: (token: string, nonce: string) => void) {
  const gis = await loadGis();
  const nonce = crypto.randomUUID();
  gis.accounts.id.initialize({
    client_id: clientId,
    nonce: await sha256(nonce),
    callback: (r: Credential) => onToken(r.credential, nonce),
    use_fedcm_for_prompt: true,
    use_fedcm_for_button: true,
    auto_select: false,
    cancel_on_tap_outside: true,
    context: "signin",
    itp_support: true,
  });
  return {
    renderButton: (el: HTMLElement, text: "signin_with" | "signup_with") =>
      gis.accounts.id.renderButton(el, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text,
        logo_alignment: "center",
        locale: "it",
        width: Math.min(400, Math.max(200, Math.round(el.getBoundingClientRect().width))),
      }),
    prompt: () => gis.accounts.id.prompt(),
    cancel: () => gis.accounts.id.cancel(),
  };
}

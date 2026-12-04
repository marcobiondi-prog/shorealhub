/** Traduce in italiano gli errori più comuni di Supabase e del browser. */
export function friendlyError(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  const rules: [RegExp, string][] = [
    [/exceeded the maximum allowed size|payload too large|entity too large/i, "il file supera il limite di 50 MB."],
    [/mime type .* is not supported|invalid mime/i, "formato del file non supportato."],
    [
      /failed to fetch|networkerror|load failed|network request failed/i,
      "connessione assente: controlla la rete e riprova.",
    ],
    [/jwt expired|invalid jwt|not authenticated/i, "sessione scaduta: esci e accedi di nuovo."],
    [/row-level security|permission denied|unauthorized/i, "operazione non consentita."],
    [/duplicate key|already exists/i, "esiste già."],
    [/quota|insufficient storage/i, "spazio di archiviazione esaurito."],
    [/timeout|timed out/i, "il server non ha risposto in tempo, riprova."],
  ];
  return rules.find(([re]) => re.test(msg))?.[1] ?? msg;
}

/** Prima lettera maiuscola, per i messaggi mostrati da soli. */
export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

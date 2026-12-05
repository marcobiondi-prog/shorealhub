import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Termini di servizio" };

export default function Termini() {
  return (
    <LegalPage title="Termini di servizio">
      <p>Usando Reelhub accetti questi termini.</p>

      <h2>Il servizio</h2>
      <p>
        Reelhub ti aiuta a creare showreel dai tuoi video e dalle tue foto. Il servizio è offerto così com&apos;è, senza
        garanzia che sia sempre disponibile o privo di errori: tieni sempre una copia dei tuoi file originali.
      </p>

      <h2>I tuoi contenuti</h2>
      <ul>
        <li>
          I file che carichi restano tuoi. Ci dai solo il permesso di conservarli ed elaborarli per farti usare
          l&apos;app.
        </li>
        <li>Carica solo materiale di cui hai i diritti, compresa la musica.</li>
        <li>
          Pubblicando un reel in Classifica o scrivendo nelle Discussioni, li rendi visibili agli altri utenti. Puoi
          toglierli quando vuoi.
        </li>
      </ul>

      <h2>Uso corretto</h2>
      <p>
        Non usare Reelhub per contenuti illegali, offensivi o che violano diritti altrui, e non tentare di accedere ai
        dati di altri utenti. Possiamo rimuovere contenuti o sospendere account che non rispettano queste regole.
      </p>

      <h2>Spazio e servizi esterni</h2>
      <p>
        Lo spazio gratuito per i file è limitato. Se colleghi Google Drive, i file usano lo spazio del tuo account
        Google e valgono anche i termini di Google.
      </p>

      <h2>Privacy</h2>
      <p>
        Come trattiamo i dati è spiegato nell&apos;<Link href="/privacy">informativa sulla privacy</Link>.
      </p>

      <h2>Modifiche</h2>
      <p>Possiamo aggiornare questi termini; la data in alto indica l&apos;ultima modifica.</p>
    </LegalPage>
  );
}

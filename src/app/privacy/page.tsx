import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <LegalPage title="Informativa sulla privacy">
      <p>
        Reelhub è un&apos;app web per creare showreel video: carichi clip e foto, l&apos;app sceglie i momenti migliori
        e monta il reel, che puoi rifinire ed esportare. Questa pagina spiega quali dati usa e come.
      </p>

      <h2>Dati dell&apos;account</h2>
      <p>
        Se accedi con Google, Reelhub riceve il tuo nome, il tuo indirizzo email e la foto del profilo. Se ti registri
        con email e password, solo l&apos;email. Li usiamo per farti accedere e per mostrare il tuo profilo
        nell&apos;app (per esempio in Classifica e nelle Discussioni). Nel Profilo puoi aggiungere ruolo, città e
        contatti, che compaiono nei titoli dei tuoi reel.
      </p>

      <h2>I tuoi file e i tuoi reel</h2>
      <ul>
        <li>
          Clip, foto, musica e audio che carichi sono salvati nello spazio privato del tuo account su Supabase, oppure
          nel tuo Google Drive se lo colleghi (vedi sotto). Solo tu puoi vederli.
        </li>
        <li>
          Copertine delle clip, progetti, montaggi e cronologia sono salvati nel database dell&apos;app, legati al tuo
          account.
        </li>
        <li>
          I reel che scegli di pubblicare in Classifica e i messaggi nelle Discussioni sono visibili agli altri utenti.
        </li>
        <li>
          L&apos;analisi delle clip (momenti migliori, inquadrature, analisi avanzata con l&apos;intelligenza
          artificiale) avviene nel tuo browser: le immagini non vengono inviate a servizi di intelligenza artificiale
          esterni.
        </li>
      </ul>

      <h2>Google Drive</h2>
      <p>
        Se colleghi Google Drive dal Profilo, Reelhub chiede solo il permesso <strong>drive.file</strong>: può creare,
        leggere e modificare <strong>esclusivamente i file che crea lui</strong>, nella cartella «Reelhub» del tuo
        Drive. Non vede né modifica gli altri file del tuo Drive. Legge anche lo spazio usato del tuo account Google,
        per mostrartelo nell&apos;app.
      </p>
      <p>
        I file del Drive si scaricano nel tuo browser per riprodurli e montarli; non vengono copiati sui server di
        Reelhub. Il permesso di accesso a Drive è conservato in un cookie protetto del tuo browser. Puoi scollegare
        Drive in qualsiasi momento dal Profilo oppure da{" "}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
          myaccount.google.com/permissions
        </a>
        ; i file già salvati restano nel tuo Drive.
      </p>
      <p>
        L&apos;uso e il trasferimento ad altre app delle informazioni ricevute dalle API di Google rispettano le{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Norme relative ai dati utente dei servizi API di Google
        </a>
        , inclusi i requisiti di uso limitato (Limited Use). I dati di Google non vengono venduti, non sono usati per
        pubblicità e non sono usati per addestrare modelli di intelligenza artificiale.
      </p>

      <h2>Servizi usati</h2>
      <ul>
        <li>Vercel, che ospita l&apos;app.</li>
        <li>Supabase, per accesso, database e archivio dei file.</li>
        <li>Google, per l&apos;accesso con Google e, se lo colleghi, Google Drive.</li>
        <li>
          Hugging Face e jsDelivr, da cui il browser scarica il modello di analisi avanzata quando la attivi (senza
          inviare le tue immagini).
        </li>
      </ul>
      <p>Non usiamo pubblicità né strumenti di tracciamento di terze parti.</p>

      <h2>Conservazione e cancellazione</h2>
      <p>
        I dati restano finché hai l&apos;account. Puoi eliminare clip, reel e lavori dall&apos;app in qualsiasi momento.
        Per eliminare l&apos;account e tutti i dati collegati, scrivi all&apos;indirizzo di assistenza indicato nella
        schermata di accesso con Google di Reelhub.
      </p>

      <h2>I tuoi diritti</h2>
      <p>
        Puoi chiedere di vedere, correggere, esportare o cancellare i tuoi dati e opporti al loro uso, come previsto dal
        Regolamento europeo sulla protezione dei dati (GDPR).
      </p>
    </LegalPage>
  );
}

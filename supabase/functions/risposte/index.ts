// Supabase Edge Function "risposte": legge da sola la casella info@ e prepara il lavoro per Claude.
// La chiama solo il lavoro pg_cron "risposte" (ogni ora) con la chiave nel Vault (la stessa di lotto-mattina).
//
// 1) Mail nuove su info@ (dall'ultimo uid visto, regola risposte_ultimo_uid):
//    - mail tornate indietro (mailer-daemon, "Undelivered"…): l'indirizzo che non funziona va in
//      scanner_attori.email_rimbalzata / rimbalzo_il, e in risposte_mail con tipo "rimbalzo".
//    - risposte di chi abbiamo scritto (CRM, o cantine che hanno ricevuto l'avviso): testo in risposte_mail,
//      contatto nel CRM (entra da solo se non c'era) con risposta_il.
//    La mail resta "da leggere" in Posta info@.
//    Di notte Claude (routine) legge risposte_mail: aggiorna le schede e, per i rimbalzi, cerca un'email nuova.
// 2) Rimandi: alle cantine con un'email nuova trovata dopo un rimbalzo rimanda la mail "cantina aggiunta"
//    (per riprovare lo stesso indirizzo dopo un problema temporaneo, Claude scrive email_rimbalzata = 'temporaneo:<email>'),
//    una volta per indirizzo, solo nei giorni feriali non festivi tra le 9:30 e le 18 ora italiana.
// Con {"prova": true} dice cosa farebbe, senza cambiare né mandare nulla.
import { ImapFlow } from "npm:imapflow@2.11.0";
import nodemailer from "npm:nodemailer@10.4.1";
import PostalMime from "npm:postal-mime@4.2.0";
import { testoInHtml, FIRMA_TESTO, compila, primaEmail, SEGNAPOSTO } from "./firma.js";

const URL_DB = Deno.env.get("SUPABASE_URL")!;
const CHIAVE_DB = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const INFO = "info@bevotoscano.com";
const PER_GIRO = 40;          // mail lette al massimo per giro (il giro dopo continua)
const DAL = "2026-12-01";     // al primo giro guarda le mail da questa data

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function db(percorso: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  const r = await fetch(`${URL_DB}/rest/v1/${percorso}`, {
    method: init.method || "GET",
    headers: { apikey: CHIAVE_DB, Authorization: `Bearer ${CHIAVE_DB}`, "Content-Type": "application/json", ...(init.prefer ? { Prefer: init.prefer } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!r.ok) throw new Error(`${percorso}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const regola = async (nome: string) => ((await db(`scanner_regole?nome=eq.${nome}&select=testo`))?.[0]?.testo ?? "").trim();
const scriviRegola = (nome: string, testo: string) =>
  db("scanner_regole?on_conflict=nome", { method: "POST", body: [{ nome, testo }], prefer: "resolution=merge-duplicates,return=minimal" });

// ---------- riconoscere chi scrive ----------
const minuscolo = (x: unknown) => String(x || "").trim().toLowerCase();
// Caselle di tutti: lì il dominio non dice di che cantina si tratta.
const COMUNI = /^(gmail|googlemail|libero|hotmail|outlook|live|yahoo|icloud|me|alice|tim|tin|virgilio|tiscali|fastwebnet|email|inwind|aruba|pec|legalmail|msn|protonmail)\./i;
const dominio = (x: unknown) => {
  const d = minuscolo(x).replace(/^.*@/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
  return d.includes(".") && !COMUNI.test(d) ? d : null;
};
const RIMBALZO_DA = /mailer-daemon|postmaster|mail delivery|delivery subsystem|mail-daemon/i;
const RIMBALZO_OGGETTO = /undeliver|undelivered|delivery status|delivery fail|failure notice|returned mail|non recapitat|mancata consegna|impossibile recapitare|rejected|message not delivered|delivery has failed|nicht zustellbar/i;
// Risposte automatiche (fuori ufficio, chiusure): entrano nel CRM ma non sono "da rispondere".
const AUTOMATICA_OGGETTO = /^(auto|automatic reply|risposta automatica|out of office|fuori ufficio|abwesenheit|r[ée]ponse automatique)|chiusura per|christmas closure|closed for/i;
const AUTOMATICA_INTESTAZIONE = /^(auto-submitted:\s*auto-(replied|generated)|x-autoreply:|x-autorespond:)/im;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

type Attore = { id: number; nome: string; tipo: string; comune: string | null; indirizzo: string | null; email: string | null; telefono: string | null; instagram: string | null; sito: string | null; avviso_il: string | null; email_rimbalzata: string | null; email_provate: string[] | null };
type Contatto = { id: number; cantina: string; email: string | null; sito: string | null; attore_id: number | null; contattato_il: string | null; risposta_il: string | null };

const handle = (u: unknown) => String(u || "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, "") || null;
const daAttore = (a: Attore) => ({
  cantina: a.nome, tipo: a.tipo === "enoteca" ? "enoteca" : "cantina", comune: a.comune, indirizzo: a.indirizzo,
  email: primaEmail(a.email) || null, telefoni: a.telefono, instagram: handle(a.instagram), sito: a.sito,
  attore_id: a.id, origine: "risposta", fonte: "Ha risposto alla mail «cantina aggiunta»", contattato_il: a.avviso_il,
});

// Ora italiana e festivi (niente mail a Natale, Pasqua e simili).
function adessoInItalia() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const settimana = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday as string] || 0;
  return { anno: Number(p.year), giorno: `${p.year}-${p.month}-${p.day}`, mmgg: `${p.month}-${p.day}`, settimana, minuti: Number(p.hour) * 60 + Number(p.minute) };
}
function pasquetta(anno: number) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  const x = new Date(Date.UTC(anno, mese - 1, giorno + 1));
  return `${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
}
const FESTIVI = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-24", "12-25", "12-26", "12-31"];
const giornoDiLavoro = (o: ReturnType<typeof adessoInItalia>) => o.settimana <= 5 && !FESTIVI.includes(o.mmgg) && o.mmgg !== pasquetta(o.anno);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ errore: "Usa POST" }, 405);
  const inizio = Date.now();
  const chiave = await db("rpc/lotto_mattina_chiave", { method: "POST", body: {} }).catch(() => null);
  if (!chiave || req.headers.get("x-chiave") !== chiave) return json({ errore: "non autorizzato" }, 401);
  let prova = false;
  try { prova = !!(await req.json())?.prova; } catch { /* corpo vuoto */ }

  const password = Deno.env.get("ARUBA_PASSWORD");
  if (!password) return json({ errore: "manca ARUBA_PASSWORD" }, 503);
  const utente = Deno.env.get("ARUBA_USER") || INFO;
  const auth = { user: utente, pass: password };

  // Chi abbiamo scritto: CRM e cantine che hanno ricevuto l'avviso.
  const [contatti, attori]: [Contatto[], Attore[]] = await Promise.all([
    db("contatti_produttori?select=id,cantina,email,sito,attore_id,contattato_il,risposta_il"),
    db("scanner_attori?or=(avviso_il.not.is.null,email_rimbalzata.not.is.null)&select=id,nome,tipo,comune,indirizzo,email,telefono,instagram,sito,avviso_il,email_rimbalzata,email_provate&limit=5000"),
  ]);
  const perEmail = (lista: { email: string | null }[], e: string) => lista.find((x) => minuscolo(primaEmail(x.email)) === e);
  const perDominio = <T extends { email: string | null; sito?: string | null }>(lista: T[], e: string) => {
    const d = dominio(e);
    return d ? lista.find((x) => dominio(primaEmail(x.email)) === d || dominio(x.sito) === d) : undefined;
  };

  const esito = { lette: 0, risposte: [] as string[], rimbalzi: [] as string[], ignorate: 0, rimandate: [] as string[], errori: [] as string[], prova };

  // ---------- 1) mail nuove ----------
  const ultimo = parseInt(await regola("risposte_ultimo_uid"), 10) || 0;
  let visto = ultimo;
  const c = new ImapFlow({ host: "imaps.aruba.it", port: 993, secure: true, auth, logger: false });
  await c.connect();
  try {
    const lock = await c.getMailboxLock("INBOX");
    try {
      let uids: number[] = ultimo
        ? ((await c.search({ uid: `${ultimo + 1}:*` }, { uid: true })) || []).filter((u: number) => u > ultimo)
        : ((await c.search({ since: new Date(DAL) }, { uid: true })) || []);
      uids = uids.sort((a, b) => a - b).slice(0, PER_GIRO);
      for (const uid of uids) {
        if (Date.now() - inizio > 110000) break;
        const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
        if (!m) { visto = uid; continue; }
        const sorgente = new TextDecoder().decode(m.source);
        const p = await PostalMime.parse(m.source);
        const da = minuscolo(p.from?.address);
        const oggetto = p.subject || "(senza oggetto)";
        const data = p.date ? new Date(p.date).toISOString() : new Date().toISOString();
        const testo = (p.text || String(p.html || "").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ")).slice(0, 20000);
        esito.lette++;

        if (RIMBALZO_DA.test(`${da} ${p.from?.name || ""}`) || RIMBALZO_OGGETTO.test(oggetto)) {
          // Gli indirizzi nella mail tornata indietro che sono di una cantina a cui abbiamo scritto.
          const trovati = [...new Set((sorgente.match(EMAIL) || []).map(minuscolo))].filter((e) => !e.endsWith("@bevotoscano.com"));
          for (const e of trovati) {
            const a = attori.find((x) => minuscolo(primaEmail(x.email)) === e);
            const k = !a && perEmail(contatti, e) as Contatto | undefined;
            if (!a && !k) continue;
            esito.rimbalzi.push(`${a?.nome || k && k.cantina} <${e}>`);
            if (prova) continue;
            await db("risposte_mail?on_conflict=uid", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
              body: { uid, tipo: "rimbalzo", attore_id: a?.id || (k && k.attore_id) || null, contatto_id: (k && k.id) || null, da_email: e, da_nome: a?.nome || (k && k.cantina), oggetto, data, testo: testo.slice(0, 4000) } });
            // l'indirizzo finisce tra quelli da non usare più; Claude stanotte ne cerca un altro
            if (a) {
              const provate = [...new Set([...(a.email_provate || []), e])];
              await db(`scanner_attori?id=eq.${a.id}`, { method: "PATCH", prefer: "return=minimal", body: { email_rimbalzata: e, rimbalzo_il: data, email_provate: provate } });
              a.email_provate = provate;
            }
            break; // una mail tornata indietro = un indirizzo
          }
          visto = uid;
          continue;
        }

        if (!da || da.endsWith("@bevotoscano.com")) { esito.ignorate++; visto = uid; continue; }
        let k: Contatto | undefined = perEmail(contatti, da) as Contatto | undefined || perDominio(contatti, da);
        const a = !k ? (perEmail(attori.filter((x) => x.avviso_il && data > x.avviso_il), da) as Attore | undefined || perDominio(attori.filter((x) => x.avviso_il && data > x.avviso_il), da)) : undefined;
        if (!k && !a) { esito.ignorate++; visto = uid; continue; }
        esito.risposte.push(`${k?.cantina || a?.nome} <${da}>: ${oggetto}`);
        if (prova) { visto = uid; continue; }
        if (!k && a) {
          k = perEmail(contatti.filter((x) => x.attore_id === a.id), primaEmail(a.email) || "") as Contatto | undefined || contatti.find((x) => x.attore_id === a.id);
          if (!k) { k = (await db("contatti_produttori", { method: "POST", body: daAttore(a), prefer: "return=representation" }))[0] as Contatto; contatti.push(k); }
        }
        await db("risposte_mail?on_conflict=uid", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
          body: { uid, tipo: "risposta", automatica: AUTOMATICA_OGGETTO.test(oggetto) || AUTOMATICA_INTESTAZIONE.test(sorgente.split(/\r?\n\r?\n/)[0]), contatto_id: k!.id, attore_id: k!.attore_id || a?.id || null, da_email: da, da_nome: p.from?.name || null, oggetto, data, testo } });
        if (!k!.risposta_il || data > k!.risposta_il) {
          await db(`contatti_produttori?id=eq.${k!.id}`, { method: "PATCH", prefer: "return=minimal", body: { risposta_il: data, risposta_oggetto: oggetto } });
          k!.risposta_il = data;
        }
        visto = uid;
      }
    } finally { lock.release(); }
  } catch (e) {
    esito.errori.push(`lettura: ${String((e as Error)?.message || e)}`);
  } finally {
    await c.logout().catch(() => c.close());
  }
  if (!prova && visto > ultimo) await scriviRegola("risposte_ultimo_uid", String(visto));

  // ---------- 2) rimandi dopo un rimbalzo ----------
  const ora = adessoInItalia();
  const inOrario = giornoDiLavoro(ora) && ora.minuti >= 9 * 60 + 30 && ora.minuti <= 18 * 60;
  const modello = (await db("modelli_mail?chiave=eq.cantina_aggiunta&select=*"))?.[0];
  const daRimandare = attori.filter((a) => a.email_rimbalzata && primaEmail(a.email) && minuscolo(primaEmail(a.email)) !== minuscolo(a.email_rimbalzata)
    // mai a un indirizzo già tornato indietro (tranne il riprova dopo un problema temporaneo)
    && (a.email_rimbalzata.startsWith("temporaneo:") || !(a.email_provate || []).map(minuscolo).includes(minuscolo(primaEmail(a.email)))));
  if (daRimandare.length && modello && (inOrario || prova)) {
    // solo chi non ha già avuto il rimando dopo l'ultimo rimbalzo
    const righe: { id: number; rimbalzo_il: string; rimandata_il: string | null; stato: string }[] =
      await db(`scanner_attori?id=in.(${daRimandare.map((a) => a.id).join(",")})&select=id,rimbalzo_il,rimandata_il,stato`);
    const smtp = nodemailer.createTransport({ host: "smtps.aruba.it", port: 465, secure: true, auth });
    for (const a of daRimandare) {
      const r = righe.find((x) => x.id === a.id);
      if (!r || r.stato !== "approvato" || (r.rimandata_il && r.rimandata_il > r.rimbalzo_il)) continue;
      if (Date.now() - inizio > 130000) break;
      const a2 = primaEmail(a.email)!;
      const mail = compila(modello, { saluto: "Buongiorno", nome: a.nome, link: `bevotoscano.com/cantine/${a.id}` });
      if (SEGNAPOSTO.test(mail.oggetto + mail.testo)) { esito.errori.push(`${a.nome}: segnaposto nel modello`); continue; }
      esito.rimandate.push(`${a.nome} <${a2}>`);
      if (prova) continue;
      try {
        await smtp.sendMail({ from: { name: Deno.env.get("ARUBA_NOME") || "Bevotoscano", address: utente }, to: a2, subject: mail.oggetto,
          text: `${mail.testo.trim()}\n\n${FIRMA_TESTO}`, html: testoInHtml(mail.testo) });
        const adesso = new Date().toISOString();
        await db(`scanner_attori?id=eq.${a.id}`, { method: "PATCH", prefer: "return=minimal", body: { rimandata_il: adesso, avviso_il: adesso } });
      } catch (e) {
        esito.errori.push(`${a.nome}: ${String((e as Error)?.message || e)}`);
      }
    }
  }

  return json(esito);
});

// Supabase Edge Function "lotto-mattina": pubblica il lotto di cantine preparato la sera prima
// e manda a ognuna la mail "cantina aggiunta" (modello in Produttori > Modelli mail).
// La chiama solo il lavoro pg_cron "lotto-mattina" (lun-ven non festivi, dalle 9:30 ora italiana) con la chiave
// che sta nel Vault del database. Regole in Scanner > Regole:
//   pubblicazione_auto = attiva | ferma      interruttore generale
//   lotto_prossimo     = N                    il lotto da pubblicare ("Lotto N ·" nella nota admin)
//   lotto_ultimo_giorno, lotto_di_oggi, lotto_riepilogo_giorno: scritte dalla funzione (un lotto al giorno)
// Gira ogni 15 minuti tra le 9:30 e le 10:30: il primo giro pubblica, i giri dopo finiscono le mail.
// Con {"prova": true} dice cosa farebbe, senza cambiare né mandare nulla.
import { ImapFlow } from "npm:imapflow@2.11.0";
import nodemailer from "npm:nodemailer@10.4.1";
import { testoInHtml, FIRMA_TESTO, compila, primaEmail, SEGNAPOSTO } from "./firma.js";

const URL_DB = Deno.env.get("SUPABASE_URL")!;
const CHIAVE_DB = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MASSIMO = 30;
const INFO = "info@bevotoscano.com";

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

// Ora italiana: giorno (AAAA-MM-GG), giorno della settimana (1 = lunedì) e minuti dalla mezzanotte.
function adessoInItalia() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const settimana = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday as string] || 0;
  return { anno: Number(p.year), giorno: `${p.year}-${p.month}-${p.day}`, mmgg: `${p.month}-${p.day}`, settimana, minuti: Number(p.hour) * 60 + Number(p.minute) };
}

// Festivi (decisione di Ronny del 25/12: solo giorni feriali): niente lotto né mail. Il lotto preparato aspetta il primo giorno utile.
// Stessa lista della funzione "risposte".
function pasquetta(anno: number) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  const x = new Date(Date.UTC(anno, mese - 1, giorno + 1));
  return `${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
}
const FESTIVI = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-24", "12-25", "12-26", "12-31"];

// Invia da info@ (SMTP Aruba, porta 465) e mette una copia in "Posta inviata", come la funzione "posta".
function creaInvio(password: string) {
  const utente = Deno.env.get("ARUBA_USER") || INFO;
  const auth = { user: utente, pass: password };
  const smtp = nodemailer.createTransport({ host: "smtps.aruba.it", port: 465, secure: true, auth });
  return {
    async invia({ a, oggetto, testo, html }: { a: string; oggetto: string; testo: string; html?: string }) {
      const mail = { from: { name: Deno.env.get("ARUBA_NOME") || "Bevotoscano", address: utente }, to: a, subject: oggetto, text: testo, html };
      // deno-lint-ignore no-explicit-any
      const raw: any = await new Promise((ok, ko) =>
        nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" }).sendMail(mail, (e, info) => (e ? ko(e) : ok(info.message))));
      await smtp.sendMail({ envelope: { from: utente, to: [a] }, raw });
      try {
        const c = new ImapFlow({ host: "imaps.aruba.it", port: 993, secure: true, auth, logger: false });
        await c.connect();
        try {
          const l = await c.list();
          const inviata = (l.find((m) => m.specialUse === "\\Sent") || l.find((m) => /sent|inviat/i.test(m.path)))?.path;
          if (inviata) await c.append(inviata, raw, ["\\Seen"]);
        } finally { await c.logout().catch(() => c.close()); }
      } catch { /* la mail è partita comunque */ }
    },
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ errore: "Usa POST" }, 405);
  const inizio = Date.now();
  const chiave = await db("rpc/lotto_mattina_chiave", { method: "POST", body: {} }).catch(() => null);
  if (!chiave || req.headers.get("x-chiave") !== chiave) return json({ errore: "non autorizzato" }, 401);

  let prova = false;
  try { prova = !!(await req.json())?.prova; } catch { /* corpo vuoto */ }

  const ora = adessoInItalia();
  const stato = await regola("pubblicazione_auto");
  const n = parseInt(await regola("lotto_prossimo"), 10);
  const ultimo = await regola("lotto_ultimo_giorno");
  const salta = (motivo: string) => json({ fatto: false, motivo, prova });

  if (stato !== "attiva") return salta(`pubblicazione_auto = "${stato || "vuota"}"`);
  if (!(n > 0)) return salta("lotto_prossimo non impostato");
  if (!prova) {
    if (ora.settimana > 5) return salta("sabato o domenica");
    if (FESTIVI.includes(ora.mmgg) || ora.mmgg === pasquetta(ora.anno)) return salta("giorno festivo");
    if (ora.minuti < 9 * 60 + 25 || ora.minuti > 10 * 60 + 30) return salta(`fuori orario (${Math.floor(ora.minuti / 60)}:${String(ora.minuti % 60).padStart(2, "0")})`);
  }

  const modello = (await db("modelli_mail?chiave=eq.cantina_aggiunta&select=*"))?.[0];
  const lotto = (k: number) => `note_admin=ilike.${encodeURIComponent(`Lotto ${k} ·*`)}`;

  // 1) pubblica il lotto (una volta al giorno)
  let pubblicate: { id: number; nome: string }[] = [];
  if (prova || ultimo !== ora.giorno) {
    const righe = await db(`scanner_attori?select=id,nome,email,avviso_il,produce&qualifica=eq.proposta&attivo=is.true&${lotto(n)}&order=id&limit=${MASSIMO}`);
    pubblicate = (righe || []).filter((r: { produce: boolean | null }) => r.produce !== false);
    if (prova) {
      return json({ prova: true, lotto: n, ora, pubblicherei: pubblicate.map((r) => `${r.id} ${r.nome}`), modelloAutomatico: !!modello?.automatico });
    }
    await scriviRegola("lotto_ultimo_giorno", ora.giorno);
    if (pubblicate.length) {
      const adesso = new Date().toISOString();
      await db(`scanner_attori?id=in.(${pubblicate.map((r) => r.id).join(",")})&qualifica=eq.proposta`, { method: "PATCH", body: { qualifica: "confermata", confermata_il: adesso, stato: "approvato", approvato: adesso }, prefer: "return=minimal" });
      await scriviRegola("lotto_prossimo", String(n + 1));
      await scriviRegola("lotto_di_oggi", `${ora.giorno} ${n}`);
    }
  }

  // 2) mail: tutte le cantine dei lotti pubblicate negli ultimi 3 giorni che non l'hanno ancora ricevuta.
  //    Se la funzione si ferma per il tempo, il giro dopo (ogni 15 minuti fino alle 10:30) riparte da qui.
  const password = Deno.env.get("ARUBA_PASSWORD");
  const posta = password ? creaInvio(password) : null;
  const ko: string[] = [];
  let mandate = 0;
  if (modello?.automatico && posta) {
    const da = new Date(Date.now() - 3 * 86400000).toISOString();
    const coda = (await db(`scanner_attori?select=id,nome,email&qualifica=eq.confermata&stato=eq.approvato&avviso_il=is.null&confermata_il=gte.${da}&note_admin=ilike.Lotto*&order=id&limit=${MASSIMO}`) || [])
      .filter((r: { email: string }) => primaEmail(r.email));
    for (const r of coda) {
      if (Date.now() - inizio > 100000) break;
      const mail = compila(modello, { saluto: "Buongiorno", nome: r.nome, link: `bevotoscano.com/cantine/${r.id}` });
      if (SEGNAPOSTO.test(mail.oggetto + mail.testo)) { ko.push(`${r.nome}: segnaposto nel modello`); continue; }
      try {
        await posta.invia({ a: primaEmail(r.email), oggetto: mail.oggetto, testo: `${mail.testo.trim()}\n\n${FIRMA_TESTO}`, html: testoInHtml(mail.testo) });
        await db(`scanner_attori?id=eq.${r.id}`, { method: "PATCH", body: { avviso_il: new Date().toISOString() }, prefer: "return=minimal" });
        mandate++;
      } catch (e) {
        ko.push(`${r.nome}: ${String((e as Error)?.message || e)}`);
      }
    }
  } else if (modello?.automatico && !posta) ko.push("manca ARUBA_PASSWORD: nessuna mail partita");

  // 3) riepilogo a info@, una volta sola quando il lotto di oggi è uscito e la coda delle mail è vuota
  //    (o all'ultimo giro delle 10:15 se qualcosa non parte)
  const oggi = await regola("lotto_di_oggi");
  const [giornoLotto, numLotto] = oggi.split(" ");
  if (posta && giornoLotto === ora.giorno && (await regola("lotto_riepilogo_giorno")) !== ora.giorno) {
    const resto = await db(`scanner_attori?select=id&qualifica=eq.confermata&avviso_il=is.null&${lotto(Number(numLotto))}&limit=${MASSIMO}`);
    const tutte = await db(`scanner_attori?select=id,nome,email,avviso_il&qualifica=eq.confermata&${lotto(Number(numLotto))}&order=nome&limit=${MASSIMO}`);
    const inCoda = (resto || []).length && (tutte || []).some((r: { email: string; avviso_il: string | null }) => !r.avviso_il && primaEmail(r.email));
    if (!inCoda || ora.minuti >= 10 * 60 + 10) {
      const riga = (r: { id: number; nome: string; email: string; avviso_il: string | null }) =>
        `- ${r.nome} (bevotoscano.com/cantine/${r.id})${r.avviso_il ? "" : primaEmail(r.email) ? " · mail NON partita" : " · senza email"}`;
      const testo = `Lotto ${numLotto} pubblicato stamattina: ${(tutte || []).length} cantine.\n\n${(tutte || []).map(riga).join("\n")}${ko.length ? `\n\nErrori dell'ultimo giro:\n${ko.map((x) => `- ${x}`).join("\n")}` : ""}\n\nPer fermare tutto: Scanner > Regole > pubblicazione_auto = ferma.`;
      await posta.invia({ a: INFO, oggetto: `Lotto ${numLotto}: ${(tutte || []).length} cantine pubblicate`, testo }).catch(() => {});
      await scriviRegola("lotto_riepilogo_giorno", ora.giorno);
    }
  }

  return json({ fatto: true, lotto: n, pubblicate: pubblicate.length, mail: mandate, errori: ko });
});

import { contattiProduttori, salvaContatto, salvaRisposta, posta, registroScanner, online } from "./api.js";
import { primaEmail } from "./firma.js";
import { fmtData } from "./shared.js";

// CRM: le persone con cui siamo in contatto (tabella contatti_produttori).
// È un livello diverso dall'archivio: cantine, enoteche ed eventi sono i dati dell'app;
// qui finiscono le relazioni, a mano (pulsante "CRM" sulle schede) o da sole quando rispondono a info@.

let cache = null;
export const contattiCrm = () => (cache ||= contattiProduttori().catch((e) => { cache = null; throw e; }));
export const aggiornaCache = (lista) => { cache = Promise.resolve(lista); };

const handle = (u) => String(u || "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, "") || null;
const ms = (x) => (x ? new Date(x).getTime() : 0);
const stessa = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();

// Spesso risponde una persona dell'azienda da un indirizzo suo (mario@cantina.it invece di info@cantina.it):
// vale lo stesso dominio dell'email o del sito, tranne le caselle di tutti (gmail, libero…).
const COMUNI = /^(gmail|googlemail|libero|hotmail|outlook|live|yahoo|icloud|me|alice|tim|tin|virgilio|tiscali|fastwebnet|email|inwind|aruba|pec|legalmail|msn|protonmail)\./i;
const dominio = (x) => {
  const d = String(x || "").toLowerCase().replace(/^.*@/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "").trim();
  return d.includes(".") && !COMUNI.test(d) ? d : null;
};
const stessoDominio = (c, email) => {
  const d = dominio(email);
  return !!d && (d === dominio(primaEmail(c.email)) || d === dominio(c.sito));
};

export const daAttore = (a) => ({
  cantina: a.nome, tipo: a.tipo === "enoteca" ? "enoteca" : "cantina", comune: a.comune || null, indirizzo: a.indirizzo || null,
  email: primaEmail(a.email) || null, telefoni: a.telefono || null, instagram: handle(a.instagram), sito: a.sito || null,
  attore_id: a.id, origine: "archivio", fonte: "Dall'archivio delle cantine",
});
export const daEvento = (e) => ({
  cantina: e.org_nome || e.titolo, referente: e.org_referente || null, tipo: "evento", comune: e.comune || null,
  email: primaEmail(e.org_email) || null, telefoni: e.org_telefono || null, instagram: handle(e.org_social),
  evento_id: e.id, origine: "evento", fonte: `Evento: ${e.titolo}${e.inizio ? ` (${fmtData(e.inizio, false)})` : ""}`,
});

// Il contatto del CRM che corrisponde a una scheda (stessa cantina, stesso evento o stessa email).
export const trova = (lista, c) => lista.find((x) => (c.attore_id && x.attore_id === c.attore_id) || (c.evento_id && x.evento_id === c.evento_id)
  || (c.email && stessa(primaEmail(x.email), c.email)));

export async function mettiNelCrm(c) {
  const lista = await contattiCrm();
  const gia = trova(lista, c);
  if (gia) return gia;
  const r = await salvaContatto(c);
  aggiornaCache([...lista, r]);
  return r;
}

// Guarda le ultime mail arrivate su info@: chi risponde ed è nel CRM viene segnato "ha risposto";
// chi risponde a un avviso automatico (cantina aggiunta, evento pubblicato) entra nel CRM.
// Il testo di ogni risposta nuova va in risposte_mail: Claude lo legge e aggiorna CRM e scheda della cantina.
export async function controllaRisposte() {
  if (!online()) return { nuove: 0 };
  const lista = [...(await contattiCrm())];
  const mail = [];
  let pagina = await posta("lista", { cartella: "INBOX" });
  mail.push(...pagina.mail);
  if (pagina.altre) { pagina = await posta("lista", { cartella: "INBOX", prima: pagina.altre }); mail.push(...pagina.mail); }
  const [attori, eventi] = await Promise.all([
    registroScanner("scanner_attori", "avviso_il=not.is.null&select=id,nome,tipo,comune,indirizzo,email,telefono,instagram,sito,avviso_il"),
    registroScanner("eventi", "avviso_il=not.is.null&select=id,titolo,inizio,comune,org_nome,org_referente,org_email,org_telefono,org_social,avviso_il"),
  ]);
  let nuove = 0;
  for (const m of mail.sort((a, b) => ms(a.data) - ms(b.data))) {
    const da = m.da?.email;
    if (!da || /@bevotoscano\.com$/i.test(da) || !m.data) continue;
    let c = lista.find((x) => stessa(primaEmail(x.email), da)) || lista.find((x) => stessoDominio(x, da));
    if (!c) {
      const a = (attori || []).find((x) => stessa(primaEmail(x.email), da) && ms(m.data) > ms(x.avviso_il));
      const e = !a && (eventi || []).find((x) => stessa(primaEmail(x.org_email), da) && ms(m.data) > ms(x.avviso_il));
      if (!a && !e) continue;
      c = await salvaContatto({ ...(a ? daAttore(a) : daEvento(e)), origine: "risposta", contattato_il: (a || e).avviso_il });
      lista.push(c);
    }
    if (ms(c.risposta_il) >= ms(m.data) || (c.contattato_il && ms(m.data) < ms(c.contattato_il))) continue;
    await conservaTesto(c, m);
    const r = await salvaContatto({ id: c.id, risposta_il: m.data, risposta_oggetto: m.oggetto });
    lista[lista.findIndex((x) => x.id === c.id)] = r;
    nuove++;
  }
  aggiornaCache(lista);
  return { nuove, lista };
}

// Legge la mail senza segnarla come letta (in Posta info@ resta da leggere) e ne salva il testo.
// Se non riesce, la risposta conta lo stesso: il testo si recupera alla prossima.
async function conservaTesto(c, m) {
  try {
    const l = await posta("leggi", { cartella: "INBOX", uid: m.uid, segna: false });
    await salvaRisposta({
      contatto_id: c.id, uid: m.uid, da_email: l.da?.email || m.da?.email, da_nome: l.da?.nome || m.da?.nome || null,
      oggetto: l.oggetto || m.oggetto, data: m.data, testo: (l.testo || l.html.replace(/<[^>]+>/g, " ")).slice(0, 20000),
    });
  } catch (e) {
    if (e.message === "sessione") throw e;
    console.warn("Testo della risposta non salvato", m.uid, e.message);
  }
}

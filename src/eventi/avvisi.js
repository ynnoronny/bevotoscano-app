import { modelliMail, posta, segnaAvviso } from "./api.js";
import { testoInHtml, FIRMA_TESTO, compila, saluto, primaEmail, SEGNAPOSTO } from "./firma.js";
import { fmtData } from "./shared.js";
import { eventoPercorso, cantinaPercorso } from "../seo.js";
import { nomePulito } from "../racconto.js";

// Le mail che partono da info@ quando pubblichi una cantina o un evento ("ti abbiamo aggiunto…").
// Il testo sta nei modelli (Produttori > Modelli mail); ognuno ha l'interruttore "parte da sola".
// Ogni cantina o evento riceve l'avviso una volta sola (colonna avviso_il).

// Una mail da info@: testo semplice + HTML con la firma, copia in Inviate.
export async function mandaMail({ a, oggetto, testo }) {
  return posta("invia", { a, oggetto, testo: `${testo.trim()}\n\n${FIRMA_TESTO}`, html: testoInHtml(testo) });
}

let cache = null;
export async function modello(chiave) {
  if (!cache) cache = modelliMail().catch(() => []);
  return (await cache).find((m) => m.chiave === chiave);
}
export const dimenticaModelli = () => { cache = null; };

const TIPI = {
  cantina: {
    chiave: "cantina_aggiunta", tabella: "scanner_attori", cosa: (n) => (n === 1 ? "la cantina" : `le ${n} cantine`),
    email: (a) => primaEmail(a.email),
    valori: (a) => ({ saluto: "Buongiorno", nome: a.nome, link: `bevotoscano.com/${cantinaPercorso({ id: a.id, nome: nomePulito(a.nome) })}` }),
  },
  evento: {
    chiave: "evento_pubblicato", tabella: "eventi", cosa: (n) => (n === 1 ? "l'organizzatore" : `${n} organizzatori`),
    email: (e) => primaEmail(e.org_email),
    valori: (e) => ({ saluto: saluto(e.org_referente), nome: e.org_nome, titolo: e.titolo, data: fmtData(e.inizio, false), link: `bevotoscano.com/${eventoPercorso(e)}` }),
  },
};

// Manda l'avviso a chi lo deve ricevere tra le righe appena pubblicate. Restituisce una frase per l'admin, o "".
// Con una riga sola parte e basta; con più righe chiede prima conferma.
export async function avvisa(tipo, righe) {
  const t = TIPI[tipo];
  const m = await modello(t.chiave);
  if (!m || !m.automatico) return "";
  const da = righe.filter((r) => !r.avviso_il && t.email(r));
  if (!da.length) return "";
  if (da.length > 1 && !confirm(`Mandare la mail "${m.nome}" a ${t.cosa(da.length)} con un indirizzo email? Partono una alla volta da info@.`)) return "Mail non mandate.";
  let ok = 0;
  const ko = [];
  for (const r of da) {
    const mail = compila(m, t.valori(r));
    if (SEGNAPOSTO.test(mail.oggetto + mail.testo)) { ko.push(`${r.nome || r.titolo}: segnaposto nel modello`); continue; }
    try {
      await mandaMail({ a: t.email(r), ...mail });
      await segnaAvviso(t.tabella, r.id).catch(() => {});
      ok++;
    } catch (e) {
      if (e.message === "sessione") throw e;
      ko.push(`${r.nome || r.titolo}: ${e.message}`);
    }
  }
  const fatte = ok ? `✉️ Mail "${m.nome}" mandata a ${ok === 1 ? t.email(da[0]) : `${ok} indirizzi`}.` : "";
  return [fatte, ko.length ? `Non partite: ${ko.join(" · ")}` : ""].filter(Boolean).join(" ");
}

// Cosa pubblichiamo su Instagram e Facebook, e quando. Lo usano sia il sito (la cantina del giorno
// in Home) sia la pubblicazione automatica (api/social/pubblica.js), così la cantina della storia
// di oggi è la stessa che trovi aprendo bevotoscano.com dal link in bio.
//   - ogni giorno: la storia "La cantina del giorno" (con il tag alla cantina, se ha Instagram)
//   - ogni venerdì: il carosello "Questo weekend" con gli eventi da venerdì a domenica
// Qui solo calcoli e testi: niente browser, niente database.
import { CANTINE } from "../data.js";
import { nomePulito, descrizioneVera } from "../racconto.js";
import { conProvincia } from "../province.js";
import { prezzoEv } from "../eventi/shared.js";
import { chiaveNome } from "../fasce.js";
import { provinciaDi } from "../province.js";
import { zonaDi } from "../zone.js";
import { centroComune } from "../comuni.js";
import { cantinaPercorso, eventoPercorso } from "../seo.js";

export const SITO_BREVE = "bevotoscano.com";
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const GIORNI_BREVI = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];

// ---------- date, sempre all'ora italiana (i server di Vercel stanno su UTC) ----------
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });
const FMT_ORA = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });
// "2026-12-18"
export const giornoRoma = (d = new Date()) => FMT.format(new Date(d));
const daGiorno = (g) => new Date(`${g}T12:00:00Z`); // mezzogiorno: niente scherzi con l'ora legale
const spostaGiorno = (g, n) => { const d = daGiorno(g); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const giornoSettimana = (g) => daGiorno(g).getUTCDay();
export const eVenerdi = (g) => giornoSettimana(g) === 5;
export const oraRoma = (iso) => FMT_ORA.format(new Date(iso));
export const valido = (g) => /^\d{4}-\d{2}-\d{2}$/.test(String(g || "")) && !Number.isNaN(daGiorno(g).getTime());

// Il weekend di quel giorno: da venerdì a domenica (lun–gio guardano al prossimo).
export function weekendDi(g) {
  const dow = giornoSettimana(g);
  const venerdi = spostaGiorno(g, dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow);
  return { venerdi, domenica: spostaGiorno(venerdi, 2) };
}
// "19–21 dicembre", "30 gennaio – 1 febbraio"
export function etichettaWeekend({ venerdi, domenica }) {
  const a = daGiorno(venerdi), b = daGiorno(domenica);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${MESI[b.getUTCMonth()]}`
    : `${a.getUTCDate()} ${MESI[a.getUTCMonth()]} – ${b.getUTCDate()} ${MESI[b.getUTCMonth()]}`;
}

// Stesso organizzatore (o, senza organizzatore, stesso titolo) = stesso evento: una slide sola,
// con le date dalla prima all'ultima, anche se sono schede diverse in giorni diversi.
const chiaveEvento = (e) => {
  const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return n(e.org_nome) ? `org:${n(e.org_nome)}` : `tit:${n(e.titolo)}`;
};
export function accorpaEventi(lista) {
  const per = new Map();
  for (const e of lista) {
    const k = chiaveEvento(e);
    const prima = per.get(k);
    if (!prima) { per.set(k, { ...e }); continue; }
    const fine = (x) => x.fine || x.inizio;
    if (String(fine(e)) > String(fine(prima))) prima.fine = fine(e);
    if (String(e.inizio) < String(prima.inizio)) prima.inizio = e.inizio;
    if (!prima.immagine && e.immagine) prima.immagine = e.immagine;
  }
  return [...per.values()];
}

// Gli eventi del weekend: quelli che si svolgono (anche solo in parte) tra venerdì e domenica.
export function eventiDelWeekend(eventi, g, max = 9) {
  const { venerdi, domenica } = weekendDi(g);
  const lista = (eventi || [])
    .filter((e) => {
      const da = giornoRoma(e.inizio), a = e.fine ? giornoRoma(e.fine) : da;
      // di sabato o domenica, solo quelli che ci sono ancora
      return da <= domenica && a >= (g > venerdi ? g : venerdi);
    })
    .sort((x, y) => String(x.inizio).localeCompare(String(y.inizio)));
  return accorpaEventi(lista).slice(0, max);
}

// Gli eventi di quel giorno (anche quelli di più giorni che lo comprendono), per la storia "Oggi"
export function eventiDelGiorno(eventi, g, max = 3) {
  return (eventi || [])
    .filter((e) => { const da = giornoRoma(e.inizio), a = e.fine ? giornoRoma(e.fine) : da; return da <= g && a >= g; })
    .sort((x, y) => String(x.inizio).localeCompare(String(y.inizio)))
    .reduce((acc, e) => (acc.some((x) => chiaveEvento(x) === chiaveEvento(e)) ? acc : [...acc, e]), [])
    .slice(0, max);
}

// "Sab 20" o "Ven 19 – Dom 21" (per gli eventi di più giorni, solo la parte nel weekend)
export function quandoBreve(e, g) {
  const { venerdi, domenica } = weekendDi(g);
  const da = giornoRoma(e.inizio), a = e.fine ? giornoRoma(e.fine) : da;
  const f = (x) => { const d = daGiorno(x); return `${GIORNI_BREVI[d.getUTCDay()]} ${d.getUTCDate()}`; };
  const i = da < venerdi ? venerdi : da, j = a > domenica ? domenica : a;
  return i === j ? f(i) : `${f(i)} – ${f(j)}`;
}
// Per la slide: "SABATO", "20", "dicembre", "ore 18:30"
export function dataSlide(e) {
  const g = giornoRoma(e.inizio), d = daGiorno(g);
  const multi = e.fine && giornoRoma(e.fine) !== g;
  const ora = e.orario_trovato === false ? "" : multi ? `dalle ${oraRoma(e.inizio)}` : `ore ${oraRoma(e.inizio)}`;
  if (multi) {
    const f = daGiorno(giornoRoma(e.fine));
    const numero = f.getUTCMonth() === d.getUTCMonth() ? `${d.getUTCDate()}–${f.getUTCDate()}` : `${d.getUTCDate()} ${MESI[d.getUTCMonth()].slice(0, 3)} – ${f.getUTCDate()}`;
    return { sopra: `da ${GIORNI[d.getUTCDay()]}`, numero, sotto: MESI[f.getUTCMonth()], ora };
  }
  return { sopra: GIORNI[d.getUTCDay()], numero: String(d.getUTCDate()), sotto: MESI[d.getUTCMonth()], ora };
}
export const luogoEvento = (e) => [e.luogo_nome, conProvincia(e.comune)].filter(Boolean).join(", ");
export const prezzoBreve = (e) => { const p = prezzoEv(e); return p.vuoto ? "" : p.testo; };

// ---------- Instagram delle cantine ----------
// "https://www.instagram.com/lagonavini/", "instagram.com/lagonavini", "@lagonavini" → "lagonavini"
export function profiloIg(s) {
  const t = String(s || "").trim();
  if (!t) return null;
  const m = /instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(t) || /^@?([A-Za-z0-9._]{1,30})$/.exec(t);
  const u = m?.[1];
  return u && !/^(p|reel|reels|stories|explore|accounts)$/i.test(u) ? u.toLowerCase() : null;
}

// ---------- la cantina del giorno ----------
// Le cantine scritte a mano in data.js più quelle del database confermate dalla ricerca singola
// (qualifica "confermata") e con una descrizione vera: una storia senza niente da raccontare non serve.
const PRODUTTORI = new Set(["cantina", "azienda_agricola", "fattoria"]);
export function cantineDaRaccontare(attori = []) {
  const note = new Map(CANTINE.map((c) => [c.nome.toLowerCase(), c]));
  const dalDb = [];
  for (const a of attori || []) {
    const ig = profiloIg(a.instagram);
    const scritta = note.get(String(a.nome || "").toLowerCase());
    // una cantina scritta a mano prende dal database solo il profilo Instagram
    if (scritta) { if (ig && !scritta.instagram) note.set(scritta.nome.toLowerCase(), { ...scritta, instagram: ig }); continue; }
    if (!PRODUTTORI.has(a.tipo) || a.produce === false || a.qualifica !== "confermata") continue;
    if (!descrizioneVera(a.descrizione, a.nome)) continue;
    dalDb.push({ id: `r${a.id}`, db: true, nome: nomePulito(a.nome), comune: a.comune, zona: zonaDi(a.lat != null ? [a.lat, a.lng] : centroComune(a.comune)), descrizione: a.descrizione.trim(), sito: a.sito || null, foto: a.foto || null, instagram: ig });
  }
  return [...note.values(), ...dalDb];
}
// Va bene per la cantina del giorno (la stessa regola, per le schede già pronte del sito)
export const daRaccontare = (c) => !c.enoteca && (!c.db || (c.qualificata && !!c.descrizione));

// Un ordine fisso ma mescolato (non alfabetico), e ogni giorno la successiva: con N cantine
// si ripete dopo N giorni. Se se ne aggiunge una, l'ordine delle altre non cambia.
const numero = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
// Ordine fisso delle cantine, mescolato per zona: le cantine di ogni zona vengono sparse
// in modo uniforme su tutto il giro, così due giorni di fila non escono dalla stessa zona
// (finché una zona non ha più di metà delle cantine).
const perId = (a, b) => numero(a.id) - numero(b.id) || String(a.id).localeCompare(String(b.id));
export function ordinePerZona(cantine) {
  const gruppi = new Map();
  for (const c of cantine) {
    const k = String(c.zona || c.comune || "altro").trim().toLowerCase();
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(c);
  }
  const posti = [];
  for (const [k, lista] of gruppi) {
    lista.sort(perId);
    const scarto = (numero(k) % 997) / 997;
    lista.forEach((c, j) => posti.push({ c, pos: (j + scarto) / lista.length, k: numero(k) }));
  }
  posti.sort((a, b) => a.pos - b.pos || a.k - b.k);
  return posti.map((p) => p.c);
}
export function cantinaDelGiorno(cantine, g = giornoRoma()) {
  if (!cantine?.length) return null;
  const ordinate = ordinePerZona(cantine);
  const n = Math.floor(daGiorno(g).getTime() / 86400000);
  return ordinate[n % ordinate.length];
}

// L'organizzatore dell'evento su Instagram: il suo social, se è Instagram, oppure la cantina
// con lo stesso nome nel nostro elenco.
export function igEvento(e, cantine = []) {
  const dalSocial = profiloIg(e.org_social);
  if (dalSocial) return dalSocial;
  const k = chiaveNome(e.org_nome);
  return (k.length >= 3 && cantine.find((c) => c.instagram && chiaveNome(c.nome) === k)?.instagram) || null;
}

// ---------- i testi ----------
const HASHTAG = "#vinotoscano #toscana #eventidelvino #winetuscany #bevotoscano";
export function didascaliaWeekend(eventi, g, { perFacebook = false } = {}) {
  const w = weekendDi(g);
  const righe = eventi.map((e) => `• ${quandoBreve(e, g)} · ${e.titolo}${e.comune ? `, ${conProvincia(e.comune)}` : ""}${perFacebook ? `\n  https://${SITO_BREVE}/${eventoPercorso(e)}` : e._ig ? ` @${e._ig}` : ""}`);
  const dove = perFacebook
    ? `Orari, prezzi e come arrivarci, anche senza auto 👉 https://${SITO_BREVE}/eventi/weekend`
    : "Orari, prezzi e come arrivarci, anche senza auto: link in bio 👉 Eventi del weekend";
  return [`Questo weekend in Toscana, ${etichettaWeekend(w)} 🍷`, righe.join("\n"), dove, perFacebook ? "" : HASHTAG].filter(Boolean).join("\n\n");
}
export function didascaliaCantina(c, { perFacebook = false } = {}) {
  const url = `${SITO_BREVE}/${cantinaPercorso(c)}`;
  return [
    `La cantina del giorno: ${c.nome}${c.comune ? `, ${conProvincia(c.comune)}` : ""} 🍇${c.instagram ? ` @${c.instagram}` : ""}`,
    c.descrizione || "",
    perFacebook ? `Scopri la cantina e i suoi eventi 👉 https://${url}` : "La scheda completa: link in bio 👉 La cantina del giorno",
    perFacebook ? "" : HASHTAG,
  ].filter(Boolean).join("\n\n");
}

// "Bolgheri · Castagneto Carducci (Livorno)": la zona del vino, se la sappiamo, e la provincia per esteso
export function doveCantina(c) {
  const prov = provinciaDi(c.comune) || c.provincia;
  const luogo = c.comune ? `${c.comune}${prov && prov !== c.comune ? ` (${prov})` : ""}` : "";
  return [c.zona, luogo].filter(Boolean).join(" · ");
}

// Gli eventi del weekend divisi per giorno, per il riepilogo: [{ giorno: "sabato 19 dicembre", eventi: [...] }]
// Un evento di più giorni sta nel primo giorno del weekend in cui c'è (o in quello di oggi, se è già iniziato).
export function perGiorno(eventi, g) {
  const { venerdi } = weekendDi(g);
  const primo = g > venerdi ? g : venerdi;
  const gruppi = new Map();
  for (const e of eventi) {
    const da = giornoRoma(e.inizio);
    const k = da < primo ? primo : da;
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(e);
  }
  return [...gruppi.keys()].sort().map((k) => {
    const d = daGiorno(k);
    return { giorno: `${GIORNI[d.getUTCDay()]} ${d.getUTCDate()} ${MESI[d.getUTCMonth()]}`, eventi: gruppi.get(k) };
  });
}

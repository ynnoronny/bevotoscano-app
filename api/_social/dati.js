// I dati per le pubblicazioni: eventi pubblicati e cantine dal database (chiave pubblica, come il sito).
import { leggiEventi } from "../../scripts/eventi-db.mjs";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../../src/config.js";
import { cantineDaRaccontare, cantinaDelGiorno, eventiDelWeekend, eventiDelGiorno, igEvento } from "../../src/social/piano.js";

async function leggiAttori() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return [];
  const r = await fetch(`${SUPABASE_URL}/rest/v1/attori_pubblici?select=*`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}`);
  return r.json();
}

export async function cantinaDi(g) {
  return cantinaDelGiorno(cantineDaRaccontare(await leggiAttori()), g);
}

// Gli eventi del weekend, ognuno con il profilo Instagram di chi lo organizza (se lo troviamo) in _ig
export async function eventiDiOggi(g) {
  const [eventi, attori] = await Promise.all([leggiEventi(), leggiAttori().catch(() => [])]);
  const cantine = cantineDaRaccontare(attori);
  return eventiDelGiorno(eventi, g, 3).map((e) => ({ ...e, _ig: igEvento(e, cantine) }));
}

export async function weekend(g) {
  const [eventi, attori] = await Promise.all([leggiEventi(), leggiAttori().catch(() => [])]);
  const cantine = cantineDaRaccontare(attori);
  // al massimo 7: con copertina, riepilogo e "segnala" il carosello resta nei 10 di Instagram
  return eventiDelWeekend(eventi, g, 7).map((e) => ({ ...e, _ig: igEvento(e, cantine) }));
}

// La foto della cantina: la sua, o quella che troviamo sul suo sito, o un paesaggio nostro
export function fotoCantina(c, origine) {
  const q = new URLSearchParams({ ...(c.sito ? { sito: /^https?:\/\//.test(c.sito) ? c.sito : `https://${c.sito}` } : {}), nome: c.nome, comune: c.comune || "" });
  return [c.foto, `${origine}/api/foto-cantina?${q}`, `${origine}/img/colline.jpg`].filter(Boolean);
}

// L'indirizzo da cui Instagram e Facebook scaricano le immagini. Il cron di Vercel chiama l'indirizzo
// interno del deploy (…vercel.app), che è protetto da login: da lì Instagram riceverebbe la pagina
// di accesso invece della foto. Quindi fuori dai domini pubblici usiamo sempre bevotoscano.com.
export const SITO_PUBBLICO = "https://bevotoscano.com";
export const origineDi = (req) => {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
  return /(^|\.)bevotoscano\.com$/.test(host) || /^localhost(:\d+)?$/.test(host) ? `https://${host}` : SITO_PUBBLICO;
};

// La foto di un evento: la sua, o l'anteprima della pagina dell'evento o dell'organizzatore, o un paesaggio nostro
// Le foto nostre per gli eventi senza foto: 7 diverse, così nella stessa settimana non si ripetono
export const FOTO_NOSTRE = 34; // public/img/social/1..34.jpg: paesaggi, borghi, vigne, bottiglie (niente persone)
const FOTO_NOI = 6; // public/img/social/noi/1..6.jpg: Ronny e Marianna, solo per le slide "da segnalarci"
export const fotoNostra = (origine, g = "", i = 0) => {
  const settimana = Math.floor(Date.parse(g || "2026-01-01") / (7 * 864e5)) || 0;
  return `${origine}/img/social/${((i + settimana) % FOTO_NOSTRE) + 1}.jpg`;
};
export const fotoNoi = (origine, n = 0) => `${origine}/img/social/noi/${(Math.abs(n) % FOTO_NOI) + 1}.jpg`;
export function fotoEvento(e, origine, i = 0, g = "") {
  const nostra = fotoNostra(origine, g, i);
  const sito = (u) => { try { return new URL(u).origin; } catch { return null; } };
  const q = (s) => `${origine}/api/foto-cantina?${new URLSearchParams({ sito: s, nome: e.org_nome || "", comune: e.comune || "" })}`;
  // prima la pagina dell'evento (ogni evento la sua anteprima), poi il sito di chi lo pubblica
  const pagine = [e.link, e.fonte_url].filter((u) => /^https?:\/\//.test(u || ""));
  return [e.immagine, ...pagine.map(q), ...pagine.map(sito).filter(Boolean).map(q), nostra]
    .filter((u, i, l) => u && l.indexOf(u) === i);
}

// Dove porta davvero una foto: /api/foto-cantina rimanda (302) alla foto trovata; 404 = niente foto
async function dovePorta(u) {
  if (!u.includes("/api/foto-cantina?")) return u;
  try {
    const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(9000) });
    return r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
  } catch { return null; }
}

// Le foto candidate di ogni evento della lista, senza ripetere quelle già scelte per gli eventi prima
// (due eventi dello stesso portale avevano la stessa anteprima). In fondo c'è sempre una foto nostra diversa.
export async function fotoDegliEventi(eventi, origine, g) {
  const usate = new Set();
  const out = [];
  for (const [i, e] of eventi.entries()) {
    const lista = fotoEvento(e, origine, i, g);
    const nostra = lista[lista.length - 1];
    const buone = [];
    for (const u of lista.slice(0, -1)) {
      const vera = await dovePorta(u);
      if (vera && !usate.has(vera) && !buone.includes(vera)) buone.push(vera);
    }
    if (buone[0]) usate.add(buone[0]);
    out.push([...buone, nostra]);
  }
  return out;
}

// L'oroscopo del mese (lo riscrive la routine mensile a ogni cambio di segno del Sole)
import { readFileSync as leggiFile } from "node:fs";
export const oroscopoDelMese = () => JSON.parse(leggiFile(new URL("../../src/games/oroscopoMese.json", import.meta.url), "utf8"));
// il carosello dell'oroscopo esce il giorno in cui cambia il segno, o nei 4 giorni dopo se la routine lo aggiorna in ritardo
export function oroscopoDaPubblicare(g) {
  const m = oroscopoDelMese();
  const giorni = (Date.parse(g) - Date.parse(m.dal)) / 864e5;
  return giorni >= 0 && giorni <= 4 ? m : null;
}
export function didascaliaOroscopo(m, { perFacebook = false } = {}) {
  const d = (iso) => { const [, mm, gg] = iso.split("-").map(Number); return `${gg} ${["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"][mm - 1]}`; };
  return [
    `L'oroscopo del vino · ${m.edizione}, dal ${d(m.dal)} al ${d(m.al)}.`,
    m.cielo,
    "Scorri e trova il tuo segno, col suo vitigno e un bicchiere per il mese.",
    perFacebook ? "Sul sito c'è anche con chi berlo e con chi no: https://bevotoscano.com/gioca/oroscopo" : "Sul sito c'è anche con chi berlo e con chi no: link in bio.",
    perFacebook ? "" : "#oroscopodelvino #vinotoscano #bevotoscano",
  ].filter(Boolean).join("\n\n");
}

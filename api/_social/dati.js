// I dati per le pubblicazioni: eventi pubblicati e cantine dal database (chiave pubblica, come il sito).
import { leggiEventi } from "../../scripts/eventi-db.mjs";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../../src/config.js";
import { cantineDaRaccontare, cantinaDelGiorno, eventiDelWeekend, igEvento } from "../../src/social/piano.js";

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

export const origineDi = (req) => `https://${req.headers["x-forwarded-host"] || req.headers.host}`;

// La foto di un evento: la sua, o l'anteprima della pagina dell'evento o dell'organizzatore, o un paesaggio nostro
// Le foto nostre per gli eventi senza foto: 7 diverse, così nella stessa settimana non si ripetono
const FOTO_NOSTRE = 7;
export const fotoNostra = (origine, g = "", i = 0) => {
  const settimana = Math.floor(Date.parse(g || "2026-01-01") / (7 * 864e5)) || 0;
  return `${origine}/img/social/${((i + settimana) % FOTO_NOSTRE) + 1}.jpg`;
};
export function fotoEvento(e, origine, i = 0, g = "") {
  const nostra = fotoNostra(origine, g, i);
  const sito = (u) => { try { return new URL(u).origin; } catch { return null; } };
  const q = (s) => `${origine}/api/foto-cantina?${new URLSearchParams({ sito: s, nome: e.org_nome || "", comune: e.comune || "" })}`;
  return [e.immagine, ...[e.link, e.fonte_url].map(sito).filter(Boolean).map(q), nostra]
    .filter((u, i, l) => u && l.indexOf(u) === i);
}

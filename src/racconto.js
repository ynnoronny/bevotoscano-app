// Come si presenta una cantina ai visitatori: nome pulito e due righe che si leggano bene.
// Le schede arrivano dal database e a volte portano dati grezzi: il titolo del sito al posto della
// descrizione ("Agriturismo Sotto la Rocca"), un elenco di parole ("Biodinamica, villa storica"),
// un nome con la coda dell'insegna ("Roccapesta - Wine shop"). Qui li sistemiamo senza inventare
// niente: se la descrizione non è una frase vera, la scheda racconta solo quello che sappiamo
// (dove sta, cosa fa, le etichette).

// Code generiche dopo il trattino che non fanno parte del nome ("- Wine shop", "- Vendita diretta").
const CODA = /\s+[-–—|]\s+(wine\s*(shop|bar|store)|enoteca|cantina|vendita\s+diretta|venditta\s+diretta|shop|store|punto\s+vendita|home|homepage|sito\s+ufficiale|official\s+(site|website)|azienda\s+(agricola|vinicola|vitivinicola)(\s+s\.?r\.?l\.?|\s+s\.?s\.?)?|tuscany\s+vineyards\s+and\s+wines|ristorante\s+enoteca)\s*$/i;
const SIGLE = /,?\s+(s\.?r\.?l\.?|s\.?s\.?|s\.?a\.?s\.?|s\.?n\.?c\.?|s\.?p\.?a\.?)\s*$/i;

export function nomePulito(nome) {
  let n = String(nome || "").trim();
  for (let i = 0; i < 2; i++) n = n.replace(CODA, "").replace(SIGLE, "").trim();
  // TUTTO MAIUSCOLO → Solo Iniziali (lasciando le sigle corte, es. "IGT")
  if (n.length > 4 && n === n.toUpperCase() && /[A-Z]{4}/.test(n)) {
    n = n.toLowerCase().replace(/(^|[\s'’(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  }
  return n || String(nome || "");
}

// Una descrizione è "vera" se è una frase: almeno sei parole e non solo il nome ripetuto.
export function descrizioneVera(testo, nome) {
  const t = String(testo || "").trim();
  if (!t) return false;
  const parole = t.split(/\s+/).filter((p) => /\p{L}{2,}/u.test(p));
  if (parole.length < 6) return false;
  if (nome && t.toLowerCase().replace(/[^\p{L}\s]/gu, "").trim() === String(nome).toLowerCase().replace(/[^\p{L}\s]/gu, "").trim()) return false;
  return true;
}

const elenco = (v) => (v.length <= 1 ? v.join("") : `${v.slice(0, -1).join(", ")} e ${v[v.length - 1]}`);
const TIPOLOGIE = { rosso: "rossi", bianco: "bianchi", rosato: "rosati", spumante: "spumanti", dolce: "dolci", orange: "orange" };

// Cosa fa, in una frase: le etichette se le abbiamo, altrimenti le denominazioni o le tipologie.
export function cosaFa(c) {
  if (c.enoteca) return null;
  const vini = (c.vini || []).map((v) => v && v.nome).filter(Boolean);
  if (vini.length) {
    const primi = vini.slice(0, 3);
    return vini.length > 3 ? `Tra i suoi vini: ${elenco(primi)}.` : `${vini.length === 1 ? "Il suo vino è" : "I suoi vini sono"} ${elenco(primi)}.`;
  }
  const den = String(c.denominazioni || "").split(/\s*[,;·]\s*/).filter(Boolean);
  if (den.length) return `Fa ${elenco(den.slice(0, 3))}.`;
  const tip = (c.tipologie || []).map((t) => TIPOLOGIE[t]).filter(Boolean);
  if (tip.length) return `Fa vini ${elenco(tip)}.`;
  return null;
}

// Dove sta, in una frase: "Una cantina di Certaldo, in provincia di Firenze, nella zona Valdelsa."
export function doveSta(c) {
  return [c.enoteca ? `${c.tipo || "Enoteca"} a ${c.comune || "Toscana"}` : `Una cantina di ${c.comune || "Toscana"}`,
    c.provincia && `in provincia di ${c.provincia}`, c.zona && `nella zona ${c.zona}`].filter(Boolean).join(", ") + ".";
}

// Il testo della scheda: la descrizione se è una frase vera, altrimenti dove sta + cosa fa.
export const racconto = (c) => c.descrizione || [doveSta(c), cosaFa(c)].filter(Boolean).join(" ");

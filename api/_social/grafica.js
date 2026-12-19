// Le immagini per Instagram e Facebook, disegnate sul server: satori trasforma i blocchi qui sotto
// in un disegno vettoriale (con i caratteri del sito), sharp lo trasforma in JPEG (Instagram
// accetta solo JPEG). Stessi colori e caratteri della storia evento del sito (src/eventi/storia.js).
import { readFileSync } from "node:fs";
import satori from "satori";
import sharp from "sharp";
import { dataSlide, luogoEvento, prezzoBreve, quandoBreve, etichettaWeekend, weekendDi, doveCantina, perGiorno, SITO_BREVE } from "../../src/social/piano.js";
import { cantinaPercorso } from "../../src/seo.js";
import { conProvincia } from "../../src/province.js";

const font = (f) => readFileSync(new URL(`../_fonts/${f}`, import.meta.url));
let FONTS;
const caratteri = () => (FONTS ||= [
  { name: "Garamond", data: font("eb-garamond-latin-800-normal.woff"), weight: 800, style: "normal" },
  { name: "Garamond", data: font("eb-garamond-latin-500-italic.woff"), weight: 500, style: "italic" },
  { name: "Inter", data: font("inter-latin-400-normal.woff"), weight: 400, style: "normal" },
  { name: "Inter", data: font("inter-latin-600-normal.woff"), weight: 600, style: "normal" },
  { name: "Inter", data: font("inter-latin-800-normal.woff"), weight: 800, style: "normal" },
]);

const CREMA = "#F5F0E8", VIOLA = "#2E1830", VINO = "#722F37";
const TEMI = [
  { fondo: ["#2E1830", "#432543", "#722F37"], accento: "#E9C98F" },
  { fondo: ["#3A1520", "#722F37", "#B8935A"], accento: "#FFE3B0" },
  { fondo: ["#1C2230", "#432543", "#8A4A52"], accento: "#E9C98F" },
];
const tema = (n) => TEMI[Math.abs(Number(n) || 0) % TEMI.length];
const sfondo = (t) => `linear-gradient(160deg, ${t.fondo[0]} 0%, ${t.fondo[1]} 50%, ${t.fondo[2]} 100%)`;

// h("div", { stile }, figli…): i blocchi che capisce satori (come JSX, senza compilatore)
const h = (type, style = {}, ...children) => {
  const figli = children.flat().filter((c) => c !== null && c !== undefined && c !== false && c !== "");
  return { type, props: { style: { display: "flex", boxSizing: "border-box", ...style }, children: figli.length === 1 ? figli[0] : figli } };
};
const img = (src, style) => ({ type: "img", props: { src, style } });
const SERIF = "Garamond", SANS = "Inter";
const taglia = (s, n) => { s = String(s || "").trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s; };
// più lungo il titolo, più piccolo il carattere
const misura = (s, grande, piccolo, lungo = 60) => Math.round(grande - (grande - piccolo) * Math.min(1, Math.max(0, (String(s).length - 18) / (lungo - 18))));

const marchio = (t, size = 62, ombra = false) => h("div", { flexDirection: "column", alignItems: "center", ...(ombra ? { textShadow: "0 2px 12px rgba(0,0,0,0.7)" } : {}) },
  h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: size, color: CREMA }, "Bevotoscano"),
  h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: Math.round(size * 0.56), color: t.accento, marginTop: -4 }, "Il vino da vivere"));

const pillola = (testo, { chiara = false, verde = false, size = 36 } = {}) => h("div", {
  padding: "14px 34px", borderRadius: 60, fontFamily: SANS, fontWeight: 800, fontSize: size,
  background: verde ? "#2F7A4A" : chiara ? CREMA : "rgba(245,240,232,0.16)", color: verde ? "#fff" : chiara ? VIOLA : CREMA,
}, testo);

const piede = (testo, size = 36) => h("div", { justifyContent: "center", width: "100%" },
  h("div", { padding: "22px 44px", borderRadius: 60, background: "rgba(245,240,232,0.16)", color: CREMA, fontFamily: SANS, fontWeight: 600, fontSize: size }, testo));

// ---------- carosello del venerdì (1080x1350, 4:5) ----------
// finale: l'ultima slide del carosello, che riassume tutto con un altro colore e invita a segnalare un evento
function copertina(eventi, g, H, finale = false) {
  if (finale) return riepilogo(eventi, g);
  const t = tema(3);
  const storia = H > 1500;
  const elenco = eventi.slice(0, storia ? 7 : finale ? 3 : 4);
  return h("div", { width: 1080, height: H, flexDirection: "column", alignItems: "center", background: sfondo(t), padding: storia ? "240px 70px 150px" : "54px 60px 50px" },
    marchio(t, storia ? 62 : 46),
    h("div", { flexDirection: "column", alignItems: "center", marginTop: storia ? 90 : 26 },
      h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 34, letterSpacing: 8, color: t.accento }, finale ? "RICAPITOLANDO" : "EVENTI DEL VINO IN TOSCANA"),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: storia ? (finale ? 104 : 120) : (finale ? 92 : 104), color: CREMA, marginTop: 8, lineHeight: 1, whiteSpace: "nowrap" }, finale ? "Il weekend in breve" : "Questo weekend"),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: storia ? 62 : 52, color: t.accento, marginTop: storia ? 18 : 8 }, etichettaWeekend(weekendDi(g)))),
    h("div", { flexDirection: "column", width: "100%", marginTop: storia ? 80 : 30, gap: storia ? 30 : 14 },
      elenco.map((e) => {
        const d = dataSlide(e);
        const lato = storia ? 150 : 104;
        return h("div", { alignItems: "center", gap: 30, padding: storia ? "20px 30px 20px 20px" : "16px 26px 16px 16px", borderRadius: 30, background: "rgba(245,240,232,0.10)" },
          e._foto ? img(e._foto, { width: lato, height: lato, borderRadius: 22, objectFit: "cover", flexShrink: 0 }) : null,
          h("div", { flexDirection: "column", flexGrow: 1, flexShrink: 1 },
            h("div", { fontFamily: SANS, fontWeight: 800, fontSize: storia ? 26 : 24, letterSpacing: 3, color: t.accento }, `${d.sopra} ${d.numero} ${d.sotto}`.toUpperCase() + (d.ora ? `  ·  ${d.ora.toUpperCase()}` : "")),
            h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: storia ? 40 : 34, color: CREMA, lineHeight: 1.12, marginTop: 4 }, taglia(e.titolo, 95)),
            e.comune ? h("div", { fontFamily: SANS, fontSize: storia ? 28 : 26, color: "rgba(245,240,232,0.8)", marginTop: 6 }, conProvincia(e.comune)) : null));
      }),
      eventi.length > elenco.length ? h("div", { justifyContent: "center", fontFamily: SANS, fontWeight: 600, fontSize: 30, color: t.accento }, `e altri ${eventi.length - elenco.length}`) : null),
    h("div", { flexGrow: 1 }),
    finale ? h("div", { flexDirection: "column", alignItems: "center", width: "100%", gap: 18 },
      h("div", { flexDirection: "column", alignItems: "center", width: "100%", padding: "26px 30px", borderRadius: 30, background: CREMA },
        h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 50, color: VIOLA, textAlign: "center" }, "Hai un evento da consigliarci?"),
        h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 30, color: VINO, marginTop: 6, textAlign: "center" }, "Scrivicelo: lo aggiungiamo al calendario")),
      piede("Link in bio  ·  Eventi del weekend", 32))
    : storia ? piede("Link in bio  ·  Eventi del weekend", 38) : piede("Scorri per i dettagli  »"));
}

function slideEvento(e, i, tot, ig, foto = null, piedeTesto = "Link in bio  ·  Eventi del weekend") {
  const t = tema(e.id);
  const d = dataSlide(e);
  const pillole = [prezzoBreve(e)].filter(Boolean);
  const testa = h("div", { width: "100%", justifyContent: "space-between", alignItems: "center", textShadow: foto ? "0 2px 10px rgba(0,0,0,0.6)" : "none" },
    h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 46, color: CREMA }, "Bevotoscano"),
    tot ? h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 30, color: foto ? CREMA : t.accento }, `${i} / ${tot}`) : null);
  return h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", background: sfondo(t) },
    // la foto dell'evento in alto, che sfuma nel fondo, con il marchio sopra
    foto ? h("div", { width: 1080, height: 470, position: "relative", flexShrink: 0 },
      img(foto, { width: 1080, height: 470, objectFit: "cover" }),
      h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 470, background: `linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.1) 30%, rgba(0,0,0,0) 55%, ${t.fondo[0]} 100%)` }),
      h("div", { position: "absolute", left: 80, top: 56, width: 920 }, testa)) : null,
    h("div", { width: "100%", flexDirection: "column", alignItems: "center", padding: foto ? "0 80px 60px" : "56px 80px 60px", flexGrow: 1, position: "relative" },
      foto ? null : testa,
      // la data come un foglio di calendario (a cavallo della foto, se c'è)
      h("div", { flexDirection: "column", alignItems: "center", width: foto ? 300 : 380, marginTop: foto ? -170 : 50, borderRadius: 32, background: "rgba(245,240,232,0.97)", overflow: "hidden", boxShadow: "0 10px 30px rgba(0,0,0,0.35)" },
        h("div", { width: "100%", justifyContent: "center", padding: "14px 0", background: t.fondo[1], color: CREMA, fontFamily: SANS, fontWeight: 800, fontSize: 28, letterSpacing: 6 }, d.sopra.toUpperCase()),
        h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: d.numero.length > 5 ? 64 : d.numero.length > 2 ? 90 : foto ? 120 : 150, color: VIOLA, lineHeight: 1.05, marginTop: 4 }, d.numero),
        h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 42, color: VINO, marginBottom: 14 }, d.sotto)),
      d.ora ? h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 34, color: t.accento, marginTop: 22 }, d.ora) : null,
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: misura(e.titolo, foto ? 84 : 96, 58, 90), color: CREMA, textAlign: "center", lineHeight: 1.05, marginTop: 26, justifyContent: "center" }, taglia(e.titolo, 110)),
      h("div", { fontFamily: SANS, fontSize: 34, color: "rgba(245,240,232,0.9)", textAlign: "center", marginTop: 22, justifyContent: "center" }, taglia(luogoEvento(e), 80)),
      e.vini ? h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 38, color: t.accento, textAlign: "center", marginTop: 16, justifyContent: "center" }, taglia(`Nel bicchiere: ${e.vini}`, 80)) : null,
      pillole.length ? h("div", { gap: 18, marginTop: 24 }, pillole.map((p) => pillola(p, { chiara: p !== "Gratis", verde: p === "Gratis" }))) : null,
      h("div", { flexGrow: 1 }),
      ig ? h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 32, color: t.accento, marginBottom: 18 }, `@${ig}`) : null,
      piede(piedeTesto, 34)));
}

// La storia "Oggi" (1080x1920): la slide dell'evento, con in cima "Oggi" e la data
function storiaOggi(e, ig, foto) {
  const t = tema(e.id);
  return h("div", { width: 1080, height: 1920, flexDirection: "column", alignItems: "center", background: sfondo(t) },
    h("div", { flexDirection: "column", alignItems: "center", padding: "230px 0 34px" },
      h("div", { padding: "12px 34px", borderRadius: 50, background: t.accento, color: VIOLA, fontFamily: SANS, fontWeight: 800, fontSize: 34, letterSpacing: 6 }, "OGGI")),
    h("div", { width: 1080, height: 1350, flexShrink: 0 }, slideEvento(e, 0, 0, ig, foto, "Link in bio  ·  Eventi")),
    h("div", { flexGrow: 1 }));
}

// L'ultima slide del carosello: gli eventi per giorno, una riga ciascuno, e l'invito a segnalarne altri
function riepilogo(eventi, g) {
  const t = tema(1);
  const giorni = perGiorno(eventi, g);
  const tanti = eventi.length > 5;
  // "Cantine Aperte a Natale: Natale a Castellare" → "Natale a Castellare", se più eventi hanno la stessa prima parte
  const prima = (x) => (x.includes(": ") ? x.split(": ")[0] : null);
  const conta = {}; for (const e of eventi) { const p = prima(e.titolo); if (p) conta[p] = (conta[p] || 0) + 1; }
  const breve = (x) => (conta[prima(x)] > 1 ? x.slice(prima(x).length + 2) : x);
  return h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", background: sfondo(t), padding: tanti ? "54px 70px 50px" : "80px 70px 60px" },
    marchio(t, 46),
    h("div", { flexDirection: "column", alignItems: "center", marginTop: tanti ? 26 : 50 },
      h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 32, letterSpacing: 8, color: t.accento }, "RICAPITOLANDO"),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 92, color: CREMA, marginTop: 8, lineHeight: 1, whiteSpace: "nowrap" }, "Il weekend in breve"),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 50, color: t.accento, marginTop: 8 }, etichettaWeekend(weekendDi(g)))),
    h("div", { flexGrow: 1 }),
    h("div", { flexDirection: "column", width: "100%", gap: tanti ? 12 : 26 },
      giorni.map((gr) => h("div", { flexDirection: "column", width: "100%" },
        h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 28, letterSpacing: 4, color: t.accento, paddingLeft: 6 }, gr.giorno.toUpperCase()),
        // una riga per evento: il titolo (accorciato se serve) e, a destra, il comune
        gr.eventi.map((e) => h("div", { width: "100%", alignItems: "center", justifyContent: "space-between", marginTop: tanti ? 6 : 12, gap: 20, padding: tanti ? "8px 22px" : "18px 28px", borderRadius: 22, background: "rgba(245,240,232,0.12)" },
          h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: tanti ? 29 : 35, color: CREMA, flexShrink: 1, lineHeight: 1.15, ...(tanti ? { whiteSpace: "nowrap", overflow: "hidden" } : {}) }, taglia(breve(e.titolo), tanti ? (e.comune ? 46 : 56) : 90)),
          e.comune ? h("div", { fontFamily: SANS, fontSize: tanti ? 24 : 26, color: "rgba(245,240,232,0.75)", flexShrink: 0, whiteSpace: "nowrap" }, e.comune) : null))))),
    h("div", { flexGrow: 1 }),
    piede("Link in bio  ·  Eventi del weekend", 32));
}

// La slide di chiusura: una nostra foto (Ronny e Marianna) ben visibile, e la domanda in basso
function segnala(foto) {
  const t = tema(0);
  return h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", background: sfondo(t), position: "relative" },
    foto ? img(foto, { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, objectFit: "cover" }) : null,
    h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, background: "linear-gradient(180deg, rgba(20,8,20,0.45) 0%, rgba(20,8,20,0) 18%, rgba(20,8,20,0) 45%, rgba(46,24,48,0.85) 72%, rgba(46,24,48,0.95) 100%)" }),
    h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", padding: "56px 90px 90px", position: "relative" },
      marchio(t, 52, true),
      h("div", { flexGrow: 1 }),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 104, color: CREMA, textAlign: "center", lineHeight: 1.05, justifyContent: "center" }, "Hai un evento da segnalarci?"),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 50, color: t.accento, textAlign: "center", marginTop: 24, justifyContent: "center" }, "Scrivici in DM o dall'app.")));
}

// ---------- l'oroscopo del vino (carosello 1080x1350, al cambio di segno del Sole) ----------
const MESI_O = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const dataO = (iso) => { const [, m, g] = iso.split("-").map(Number); return `${g} ${MESI_O[m - 1]}`; };
const periodoSegno = (s) => `${s.dal[1]} ${MESI_O[s.dal[0] - 1].slice(0, 3)} – ${s.al[1]} ${MESI_O[s.al[0] - 1].slice(0, 3)}`;

function oroscopoCopertina(mese, foto) {
  const t = tema(0);
  return h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", background: sfondo(t), position: "relative" },
    foto ? img(foto, { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, objectFit: "cover" }) : null,
    h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, background: "linear-gradient(180deg, rgba(20,8,20,0.6) 0%, rgba(46,24,48,0.72) 45%, rgba(46,24,48,0.92) 100%)" }),
    h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", padding: "64px 90px 64px", position: "relative" },
      marchio(t, 56, true),
      h("div", { flexGrow: 1 }),
      h("div", { padding: "12px 30px", borderRadius: 50, background: t.accento, color: VIOLA, fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: 5 }, "L'OROSCOPO DEL VINO"),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 112, color: CREMA, textAlign: "center", lineHeight: 1.05, marginTop: 34, justifyContent: "center" }, mese.edizione),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 50, color: t.accento, marginTop: 18 }, `dal ${dataO(mese.dal)} al ${dataO(mese.al)}`),
      h("div", { fontFamily: SANS, fontSize: 34, color: "rgba(245,240,232,0.9)", textAlign: "center", lineHeight: 1.45, marginTop: 44, justifyContent: "center" }, "Ogni segno col suo vitigno toscano."),
      h("div", { flexGrow: 1 }),
      piede("Scorri e trova il tuo segno", 36)));
}

const rapportoSegno = (r, etichetta, SEGNI) => {
  const x = r && SEGNI.find((y) => y.id === r.segno);
  if (!x) return null;
  return h("div", { flex: 1, flexDirection: "column", padding: "22px 26px", borderRadius: 26, background: "rgba(20,8,20,0.38)" },
    h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 21, letterSpacing: 3, color: "#FFE3B0" }, etichetta),
    h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 38, color: CREMA, marginTop: 6, lineHeight: 1.1 }, x.segno),
    h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 30, color: "#FFE3B0", marginTop: 2, lineHeight: 1.15 }, r.nome),
    h("div", { fontFamily: SANS, fontSize: 24, color: CREMA, marginTop: 10, lineHeight: 1.38 }, r.testo));
};

function oroscopoSegno(s, mese, SEGNI) {
  const x = mese.testi[s.id] || {};
  return h("div", { width: 1080, height: 1350, flexDirection: "column", background: s.gradient, position: "relative" },
    h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, background: "linear-gradient(180deg, rgba(30,12,30,0.25) 0%, rgba(30,12,30,0.45) 100%)" }),
    h("div", { width: 1080, height: 1350, flexDirection: "column", padding: "64px 80px 60px", position: "relative" },
      h("div", { justifyContent: "space-between", alignItems: "center" },
        h("div", { fontFamily: SANS, fontWeight: 800, fontSize: 24, letterSpacing: 4, color: "rgba(245,240,232,0.85)" }, `L'OROSCOPO DEL VINO  ·  ${mese.edizione.toUpperCase()}`),
        h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 30, color: CREMA }, "Bevotoscano")),
      h("div", { flexGrow: 1 }),
      h("div", { alignItems: "flex-end", justifyContent: "space-between" },
        h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 124, color: CREMA, lineHeight: 1 }, s.segno),
        h("div", { padding: "12px 30px", borderRadius: 50, background: CREMA, color: VIOLA, fontFamily: SANS, fontWeight: 800, fontSize: 32, marginBottom: 12 }, s.vitigno)),
      h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 28, color: "rgba(245,240,232,0.8)", marginTop: 8, letterSpacing: 2 }, periodoSegno(s).toUpperCase()),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 56, color: "#FFE3B0", marginTop: 30, lineHeight: 1.12 }, x.titolo || ""),
      h("div", { fontFamily: SANS, fontSize: 36, color: CREMA, marginTop: 18, lineHeight: 1.42 }, x.testo || ""),
      x.vino ? h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 31, color: "#FFE3B0", marginTop: 22, lineHeight: 1.35 }, `Nel bicchiere: ${x.vino.charAt(0).toLowerCase()}${x.vino.slice(1)}`) : null,
      h("div", { flexGrow: 1 }),
      h("div", { gap: 22, marginTop: 30 },
        rapportoSegno(x.affine, "TI VA A GENIO", SEGNI),
        rapportoSegno(x.antagonista, "TI FA GIRARE LE SCATOLE", SEGNI))));
}

function oroscopoChiusura(foto) {
  const t = tema(2);
  return h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", background: sfondo(t), position: "relative" },
    foto ? img(foto, { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, objectFit: "cover" }) : null,
    h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 1350, background: "linear-gradient(180deg, rgba(20,8,20,0.55) 0%, rgba(46,24,48,0.75) 50%, rgba(46,24,48,0.9) 100%)" }),
    h("div", { width: 1080, height: 1350, flexDirection: "column", alignItems: "center", padding: "64px 90px 64px", position: "relative" },
      marchio(t, 56, true),
      h("div", { flexGrow: 1 }),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: 96, color: CREMA, textAlign: "center", lineHeight: 1.08, justifyContent: "center" }, "Con chi lo bevi questo mese?"),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 46, color: t.accento, textAlign: "center", lineHeight: 1.3, marginTop: 28, justifyContent: "center" }, "Tutti i segni anche sul sito."),
      h("div", { flexGrow: 1 }),
      piede("Link in bio  ·  Gioca  ·  Oroscopo", 36)));
}

// ---------- il detto del giorno (storia 1080x1920): il proverbio del lunario del sito su una nostra foto ----------
function detto(l, foto, piedeTesto = "Link in bio  ·  Il lunario del vino") {
  const t = tema(l.proverbio.length);
  const sotto = [l.luna && l.luna.nome, l.lavori && l.lavori.cosa].filter(Boolean).join("  ·  ");
  return h("div", { width: 1080, height: 1920, flexDirection: "column", alignItems: "center", background: sfondo(t), position: "relative" },
    foto ? img(foto, { position: "absolute", left: 0, top: 0, width: 1080, height: 1920, objectFit: "cover" }) : null,
    h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: 1920, background: "linear-gradient(180deg, rgba(20,8,20,0.6) 0%, rgba(46,24,48,0.62) 35%, rgba(46,24,48,0.72) 65%, rgba(46,24,48,0.9) 100%)" }),
    h("div", { width: 1080, height: 1920, flexDirection: "column", alignItems: "center", padding: "250px 90px 150px", position: "relative" },
      marchio(t, 62, true),
      h("div", { flexGrow: 1 }),
      h("div", { padding: "12px 30px", borderRadius: 50, background: t.accento, color: VIOLA, fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: 5 }, "IL DETTO DEL GIORNO"),
      h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 44, color: CREMA, marginTop: 26 }, l.data),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: misura(l.proverbio, 112, 78, 70), color: CREMA, textAlign: "center", lineHeight: 1.1, marginTop: 50, justifyContent: "center", textShadow: "0 2px 14px rgba(0,0,0,0.5)" }, `«${l.proverbio}»`),
      sotto ? h("div", { fontFamily: SANS, fontWeight: 600, fontSize: 34, color: t.accento, marginTop: 50, textAlign: "center", justifyContent: "center" }, sotto) : null,
      h("div", { flexGrow: 1 }),
      piede(piedeTesto, 36)));
}

// ---------- la cantina del giorno (storia 1080x1920, o post 1080x1350 per Facebook) ----------
function cantina(c, foto, H) {
  const t = tema(String(c.id).length + (c.nome || "").length);
  const storia = H > 1500;
  const altoFoto = storia ? 980 : 640;
  const fine = Math.round((altoFoto / H) * 100);
  return h("div", { width: 1080, height: H, flexDirection: "column", background: `linear-gradient(180deg, ${t.fondo[1]} 0%, ${t.fondo[1]} ${fine}%, ${t.fondo[2]} 100%)`, position: "relative" },
    h("div", { width: 1080, height: altoFoto, position: "relative" },
      foto ? img(foto, { width: 1080, height: altoFoto, objectFit: "cover" }) : null,
      // sfumatura in basso, così la foto si unisce al fondo
      h("div", { position: "absolute", left: 0, top: 0, width: 1080, height: altoFoto, background: `linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.25) 22%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 60%, ${t.fondo[1]} 100%)` }),
      h("div", { position: "absolute", top: storia ? 230 : 50, left: 0, width: 1080, justifyContent: "center" }, marchio(t, storia ? 62 : 52, true))),
    h("div", { flexDirection: "column", alignItems: "center", padding: storia ? "10px 90px 0" : "0 80px", marginTop: 10 },
      h("div", { padding: "12px 30px", borderRadius: 50, background: t.accento, color: VIOLA, fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: 5 }, "LA CANTINA DEL GIORNO"),
      h("div", { fontFamily: SERIF, fontWeight: 800, fontSize: misura(c.nome, storia ? 110 : 96, 70, 40), color: CREMA, textAlign: "center", lineHeight: 1.05, marginTop: 30, justifyContent: "center" }, c.nome),
      doveCantina(c) ? h("div", { fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: doveCantina(c).length > 34 ? 42 : 48, color: t.accento, marginTop: 14, textAlign: "center", justifyContent: "center" }, doveCantina(c)) : null,
      c.descrizione ? h("div", { fontFamily: SANS, fontSize: storia ? 38 : 34, color: "rgba(245,240,232,0.92)", textAlign: "center", lineHeight: 1.4, marginTop: 30, justifyContent: "center" }, taglia(c.descrizione, storia ? 200 : 150)) : null),
    h("div", { flexGrow: 1 }),
    h("div", { flexDirection: "column", alignItems: "center", padding: storia ? "0 0 150px" : "0 0 56px", gap: 18 },
      c.instagram ? h("div", { fontFamily: SANS, fontWeight: 800, fontSize: storia ? 46 : 38, color: CREMA }, `@${c.instagram}`) : null,
      piede(storia ? "Link in bio  ·  La cantina del giorno" : `${SITO_BREVE}/${cantinaPercorso(c)}`, storia ? 36 : 32)));
}

// ---------- foto: scaricata e rimpicciolita, poi passata a satori come dati ----------
export async function fotoComeDati(url, w = 1080, hgt = 980) {
  if (!url) return null;
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0 (compatible; BevotoscanoSocial/1.0)" } });
    if (!r.ok || !/^image\//.test(r.headers.get("content-type") || "image/")) return null;
    const dati = Buffer.from(await r.arrayBuffer());
    const { width = 0, height = 0 } = await sharp(dati).metadata();
    // troppo piccola per lo spazio che deve riempire: verrebbe sgranata, meglio passare alla prossima
    if (w >= 600 && (width < w * 0.7 || height < hgt * 0.7)) return null;
    const buf = await sharp(dati).rotate().resize(w, hgt, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch { return null; }
}

async function jpeg(albero, W, H) {
  const svg = await satori(albero, { width: W, height: H, fonts: caratteri() });
  return sharp(Buffer.from(svg)).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer();
}

export const immagineCopertina = (eventi, g, { storia = false, finale = false } = {}) => jpeg(copertina(eventi, g, storia ? 1920 : 1350, finale), 1080, storia ? 1920 : 1350);
export const immagineOroscopoCopertina = (mese, foto) => jpeg(oroscopoCopertina(mese, foto), 1080, 1350);
export const immagineOroscopoSegno = (segno, mese, SEGNI) => jpeg(oroscopoSegno(segno, mese, SEGNI), 1080, 1350);
export const immagineOroscopoChiusura = (foto) => jpeg(oroscopoChiusura(foto), 1080, 1350);
export const immagineDetto = (l, foto, piedeTesto) => jpeg(detto(l, foto, piedeTesto), 1080, 1920);
export const immagineSegnala = (foto) => jpeg(segnala(foto), 1080, 1350);
export const immagineOggi = (e, ig, foto) => jpeg(storiaOggi(e, ig, foto), 1080, 1920);
export const immagineEvento = (e, i, tot, ig, foto) => jpeg(slideEvento(e, i, tot, ig, foto), 1080, 1350);
export const immagineCantina = (c, foto, { storia = true } = {}) => jpeg(cantina(c, foto, storia ? 1920 : 1350), 1080, storia ? 1920 : 1350);

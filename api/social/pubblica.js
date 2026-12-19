// La pubblicazione automatica su Instagram e Facebook. La fa partire Vercel ogni mattina
// (vercel.json → crons), oppure a mano con ?giorno=2026-12-18.
//   - ogni giorno: storia Instagram "La cantina del giorno" (con il tag alla cantina, se ha un profilo)
//     e un post sulla pagina Facebook con il link cliccabile alla scheda
//   - il venerdì: carosello Instagram "Questo weekend" (copertina + un evento per slide, con i tag),
//     la copertina anche come storia, e un post Facebook con tutte le foto e il link agli eventi
//
// Variabili d'ambiente su Vercel (le inserisce Ronny, mai in chat):
//   META_PAGE_TOKEN  token della pagina Facebook Bevotoscano (quello "che non scade"), oppure il token
//                    di un utente che la gestisce: il token della pagina lo ricava da solo
//   SOCIAL_ATTIVO    "1" per pubblicare davvero; senza, fa solo la prova e dice cosa pubblicherebbe
//   CRON_SECRET      lo usa Vercel per far partire la pubblicazione: nessun altro può farlo
//   facoltative: META_PAGE_ID e META_IG_ID (se mancano li chiede a Meta), SOCIAL_FB=0 per non
//   pubblicare su Facebook, SOCIAL_CANTINA=0, SOCIAL_WEEKEND=0 o SOCIAL_SPECCHIO=0 per spegnere una rubrica
//   - ogni giorno, inoltre: su Facebook il post Instagram più vecchio non ancora ripubblicato (riallinea.js)
//
// Prova senza pubblicare (aperta a tutti, mostra solo dati pubblici):
//   bevotoscano.com/api/social/pubblica?prova=1&giorno=2026-12-18
// Controllo del token (dice solo il nome della pagina e del profilo Instagram collegati):
//   bevotoscano.com/api/social/pubblica?verifica=1
import { giornoRoma, valido, eVenerdi, didascaliaWeekend, didascaliaCantina } from "../../src/social/piano.js";
import { weekend, eventiDiOggi, cantinaDi, origineDi, oroscopoDaPubblicare, didascaliaOroscopo } from "../_social/dati.js";
import { specchioDelGiorno } from "./riallinea.js";

const VERSIONE = process.env.META_API_VERSION || "v25.0";
const GRAPH = `https://graph.facebook.com/${VERSIONE}`;
const acceso = (nome) => process.env[nome] !== "0";
// il token con cui pubblichiamo: quello della pagina (se META_PAGE_TOKEN è di un utente, lo ricaviamo in account())
let TOKEN = process.env.META_PAGE_TOKEN;

export async function graph(percorso, parametri = {}, metodo = "POST") {
  const corpo = new URLSearchParams();
  for (const [k, v] of Object.entries(parametri)) if (v !== undefined && v !== null) corpo.append(k, typeof v === "string" ? v : JSON.stringify(v));
  corpo.append("access_token", TOKEN);
  const url = metodo === "GET" ? `${GRAPH}/${percorso}?${corpo}` : `${GRAPH}/${percorso}`;
  const r = await fetch(url, { method: metodo, body: metodo === "GET" ? undefined : corpo, signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new Error(j.error?.error_user_msg || j.error?.message || `Meta ${r.status}`);
    e.meta = j.error;
    throw e;
  }
  return j;
}

// La pagina e il profilo Instagram collegato, dal token stesso (se non sono nelle variabili).
// META_PAGE_TOKEN può essere il token della pagina oppure quello di un utente (o utente di sistema)
// che gestisce la pagina: in quel caso prendiamo da Meta il token della pagina e usiamo quello.
export async function account() {
  TOKEN = process.env.META_PAGE_TOKEN;
  let pagine = null;
  try { pagine = (await graph("me/accounts", { fields: "id,name,access_token,instagram_business_account" }, "GET")).data; }
  catch { /* è già un token di pagina: /me/accounts vale solo per gli utenti */ }
  if (pagine?.length) {
    const p = pagine.find((x) => x.id === process.env.META_PAGE_ID) || pagine.find((x) => /bevotoscano/i.test(x.name || "")) || pagine.find((x) => x.instagram_business_account) || pagine[0];
    if (p.access_token) TOKEN = p.access_token;
    const ig = process.env.META_IG_ID || p.instagram_business_account?.id;
    if (!ig) throw new Error(`La pagina ${p.name} non ha un profilo Instagram professionale collegato`);
    return { pagina: p.id, ig };
  }
  const pagina = process.env.META_PAGE_ID || (await graph("me", { fields: "id" }, "GET")).id;
  const ig = process.env.META_IG_ID || (await graph(pagina, { fields: "instagram_business_account" }, "GET")).instagram_business_account?.id;
  if (!ig) throw new Error("La pagina Facebook non ha un profilo Instagram professionale collegato");
  return { pagina, ig };
}

// Instagram prepara il contenuto (scarica le immagini) prima di poterlo pubblicare: aspettiamo che sia pronto
async function aspettaPronto(id) {
  for (let i = 0; i < 12; i++) {
    const { status_code } = await graph(id, { fields: "status_code" }, "GET");
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram non ha accettato il contenuto (${status_code})`);
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error("Instagram ci mette troppo a preparare il contenuto");
}
async function pubblicaIg(ig, contenitore) {
  await aspettaPronto(contenitore);
  return (await graph(`${ig}/media_publish`, { creation_id: contenitore })).id;
}

// Storia con il tag: se Instagram rifiuta il tag sulle storie, la ripubblica senza
async function storiaIg(ig, image_url, tag) {
  if (tag) {
    try {
      const { id } = await graph(`${ig}/media`, { media_type: "STORIES", image_url, user_tags: [{ username: tag }] });
      return { id: await pubblicaIg(ig, id), tag: true };
    } catch (e) {
      const { id } = await graph(`${ig}/media`, { media_type: "STORIES", image_url });
      return { id: await pubblicaIg(ig, id), tag: false, notaTag: e.message };
    }
  }
  const { id } = await graph(`${ig}/media`, { media_type: "STORIES", image_url });
  return { id: await pubblicaIg(ig, id) };
}

async function caroselloIg(ig, slide, caption) {
  const figli = [];
  for (const s of slide) {
    const tag = s.tag ? [{ username: s.tag, x: 0.5, y: 0.85 }] : undefined;
    let r;
    try { r = await graph(`${ig}/media`, { image_url: s.url, is_carousel_item: "true", user_tags: tag }); }
    catch (e) { if (!tag) throw e; r = await graph(`${ig}/media`, { image_url: s.url, is_carousel_item: "true" }); } // profilo sbagliato: senza tag
    figli.push(r.id);
  }
  for (const f of figli) await aspettaPronto(f);
  const { id } = await graph(`${ig}/media`, { media_type: "CAROUSEL", children: figli.join(","), caption });
  return pubblicaIg(ig, id);
}

// Facebook: un post con una o più foto e il testo (lì i link sono cliccabili)
async function postFb(pagina, urls, message) {
  if (urls.length === 1) return (await graph(`${pagina}/photos`, { url: urls[0], message })).post_id;
  const foto = [];
  for (const url of urls) foto.push((await graph(`${pagina}/photos`, { url, published: "false" })).id);
  const parametri = { message };
  foto.forEach((id, i) => { parametri[`attached_media[${i}]`] = { media_fbid: id }; });
  return (await graph(`${pagina}/feed`, parametri)).id;
}

// Cosa si pubblica quel giorno, con le immagini e i testi
async function piano(g, origine, { solo = null, weekendOggi = false } = {}) {
  const img = (q) => `${origine}/api/social/immagine?${new URLSearchParams({ ...q, data: g })}`;
  const vuoi = (t) => !solo || solo.includes(t);
  const lavori = [];
  if (acceso("SOCIAL_SPECCHIO") && vuoi("specchio")) lavori.push({ tipo: "specchio", cosa: "su Facebook il post Instagram più vecchio non ancora ripubblicato" });
  if (acceso("SOCIAL_CANTINA") && vuoi("cantina")) {
    const c = await cantinaDi(g);
    if (c) lavori.push({
      tipo: "cantina", cantina: { id: c.id, nome: c.nome, instagram: c.instagram || null },
      storia: img({ tipo: "cantina" }), post: img({ tipo: "cantina", formato: "post" }),
      testoFacebook: didascaliaCantina(c, { perFacebook: true }),
    });
  }
  // il detto del giorno esce da solo, nel pomeriggio (secondo cron con ?solo=detto), dopo la storia della cantina
  if (acceso("SOCIAL_DETTO") && solo && solo.includes("detto")) lavori.push({ tipo: "detto", storia: img({ tipo: "detto" }) });
  if (acceso("SOCIAL_WEEKEND") && vuoi("weekend") && (eVenerdi(g) || weekendOggi)) {
    const ev = await weekend(g);
    if (ev.length) lavori.push({
      tipo: "weekend",
      slide: [{ url: img({ tipo: "copertina" }) }, ...ev.map((e, i) => ({ url: img({ tipo: "evento", n: String(i + 1) }), evento: e.titolo, tag: e._ig || null })), { url: img({ tipo: "riepilogo" }) }, { url: img({ tipo: "segnala" }) }],
      storia: img({ tipo: "storia-weekend" }),
      didascalia: didascaliaWeekend(ev, g),
      testoFacebook: didascaliaWeekend(ev, g, { perFacebook: true }),
    });
  }
  // ogni giorno con eventi: una storia "Oggi" per evento (al massimo 3), con il tag di chi lo organizza
  if (acceso("SOCIAL_OGGI") && vuoi("oggi")) {
    const ev = await eventiDiOggi(g);
    ev.forEach((e, i) => lavori.push({ tipo: "oggi", evento: e.titolo, tag: e._ig || null, storia: img({ tipo: "oggi", n: String(i + 1) }) }));
  }
  if (acceso("SOCIAL_OROSCOPO") && vuoi("oroscopo")) {
    const m = oroscopoDaPubblicare(g);
    if (m) lavori.push({
      tipo: "oroscopo", edizione: m.edizione,
      slide: Array.from({ length: 14 }, (_, n) => ({ url: img({ tipo: "oroscopo", n: String(n) }) })),
      didascalia: didascaliaOroscopo(m), testoFacebook: didascaliaOroscopo(m, { perFacebook: true }),
    });
  }
  return lavori;
}

// già uscito? Cerca l'edizione nelle didascalie degli ultimi post Instagram (così non serve tenere uno stato)
async function giaUscito(ig, testo) {
  const r = await graph(`${ig}/media`, { fields: "caption", limit: "20" }, "GET");
  return (r.data || []).some((p) => (p.caption || "").includes(testo));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const g = valido(req.query.giorno) ? String(req.query.giorno) : giornoRoma();
  const autorizzato = !!process.env.CRON_SECRET && (req.headers.authorization === `Bearer ${process.env.CRON_SECRET}` || req.query.chiave === process.env.CRON_SECRET);
  // a mano: ?solo=cantina,weekend,specchio,detto,oroscopo,oggi per fare solo alcune cose; ?weekend=1 per il carosello anche se non è venerdì
  const solo = req.query.solo ? String(req.query.solo).split(",") : null;
  const weekendOggi = req.query.weekend === "1";
  const prova = req.query.prova === "1" || !autorizzato || process.env.SOCIAL_ATTIVO !== "1" || !process.env.META_PAGE_TOKEN;

  // ?verifica=1: controlla solo che il token funzioni (nome della pagina e del profilo Instagram), senza pubblicare
  if (req.query.verifica === "1") {
    if (!process.env.META_PAGE_TOKEN) return res.status(200).json({ token: false, errore: "META_PAGE_TOKEN non c'è" });
    try {
      const { pagina, ig } = await account();
      const [p, i] = await Promise.all([graph(pagina, { fields: "name" }, "GET"), graph(ig, { fields: "username,profile_picture_url" }, "GET")]);
      return res.status(200).json({ token: true, pagina: p.name, instagram: `@${i.username}`, fotoProfilo: i.profile_picture_url, attivo: process.env.SOCIAL_ATTIVO === "1", orario: !!process.env.CRON_SECRET });
    } catch (e) { return res.status(200).json({ token: false, errore: e.message }); }
  }

  // ?prova20=1 (solo con la chiave): crea un carosello di 20 immagini (le nostre foto) SENZA pubblicarlo,
  // per sapere se Instagram ne accetta più di 10 via API. Con &pubblica=1 lo pubblica davvero.
  if (req.query.prova20 === "1") {
    if (!autorizzato) return res.status(403).json({ errore: "serve la chiave" });
    const n = Math.min(20, Number(req.query.quante) || 20);
    try {
      const { ig } = await account();
      const figli = [];
      for (let i = 1; i <= n; i++) figli.push((await graph(`${ig}/media`, { image_url: `${origineDi(req)}/img/social/${i + 7}.jpg`, is_carousel_item: "true" })).id);
      for (const f of figli) await aspettaPronto(f);
      const { id } = await graph(`${ig}/media`, { media_type: "CAROUSEL", children: figli.join(","), caption: "Prova (da cancellare)" });
      await aspettaPronto(id);
      const pubblicato = req.query.pubblica === "1" ? (await graph(`${ig}/media_publish`, { creation_id: id })).id : null;
      return res.status(200).json({ immagini: n, contenitore: id, accettato: true, pubblicato });
    } catch (e) { return res.status(200).json({ immagini: n, accettato: false, errore: e.message, meta: e.meta || null }); }
  }

  let lavori;
  try { lavori = await piano(g, origineDi(req), { solo, weekendOggi }); }
  catch (e) { return res.status(500).json({ giorno: g, errore: `Dati non disponibili: ${e.message}` }); }

  if (prova) {
    const manca = [!process.env.META_PAGE_TOKEN && "META_PAGE_TOKEN", process.env.SOCIAL_ATTIVO !== "1" && "SOCIAL_ATTIVO=1", !process.env.CRON_SECRET && "CRON_SECRET"].filter(Boolean);
    return res.status(200).json({ giorno: g, prova: true, ...(manca.length ? { perPubblicareServe: manca } : {}), lavori });
  }

  let pagina, ig;
  try { ({ pagina, ig } = await account()); }
  catch (e) { console.error("social account", e.message); return res.status(502).json({ giorno: g, errore: `Meta: ${e.message}` }); }
  const fatto = [];
  for (const l of lavori) {
    const esito = { tipo: l.tipo };
    try {
      if (l.tipo === "specchio") {
        Object.assign(esito, await specchioDelGiorno(pagina, ig));
      } else if (l.tipo === "oroscopo") {
        if (await giaUscito(ig, `L'oroscopo del vino · ${l.edizione}`)) esito.gia = true;
        else {
          // un segno per slide: 14 immagini. Se Instagram ne accetta solo 10, due caroselli
          // (copertina + Ariete…Vergine, poi copertina + Bilancia…Pesci + chiusura)
          try { esito.carosello = await caroselloIg(ig, l.slide, l.didascalia); }
          catch (e) {
            esito.notaCarosello = e.message;
            esito.carosello = [
              await caroselloIg(ig, [l.slide[0], ...l.slide.slice(1, 7)], `${l.didascalia.split("\n\n")[0]}\n\nPrima parte: dall'Ariete alla Vergine.`),
              await caroselloIg(ig, [l.slide[0], ...l.slide.slice(7)], l.didascalia.replace("\n\n", "\n\nSeconda parte: dalla Bilancia ai Pesci.\n\n")),
            ];
          }
          if (acceso("SOCIAL_FB")) esito.facebook = await postFb(pagina, l.slide.map((x) => x.url), l.testoFacebook);
        }
      } else if (l.tipo === "oggi") {
        esito.storia = await storiaIg(ig, l.storia, l.tag);
      } else if (l.tipo === "detto") {
        esito.storia = await storiaIg(ig, l.storia, null);
      } else if (l.tipo === "cantina") {
        Object.assign(esito, { storia: await storiaIg(ig, l.storia, l.cantina.instagram) });
        if (acceso("SOCIAL_FB")) esito.facebook = await postFb(pagina, [l.post], l.testoFacebook);
      } else {
        esito.carosello = await caroselloIg(ig, l.slide, l.didascalia);
        esito.storia = await storiaIg(ig, l.storia, null);
        if (acceso("SOCIAL_FB")) esito.facebook = await postFb(pagina, l.slide.map((s) => s.url), l.testoFacebook);
      }
    } catch (e) {
      esito.errore = e.message;
      console.error("social", l.tipo, e.message, e.meta || "");
    }
    fatto.push(esito);
  }
  console.log("social", g, JSON.stringify(fatto));
  return res.status(fatto.some((f) => f.errore) ? 502 : 200).json({ giorno: g, fatto });
}

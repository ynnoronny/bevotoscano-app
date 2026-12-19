// Rimettere in pari la pagina Facebook con i post già pubblicati su Instagram (una tantum).
// Ogni post Instagram viene ripubblicato sulla pagina con la sua data originale (backdated),
// così finisce indietro nel diario e non riempie il feed di oggi.
//
//   /api/social/riallinea                          elenco dei post Instagram, dal più vecchio (solo lettura)
//   /api/social/riallinea?chiave=…&da=0&quanti=5   ripubblica i post da 0 a 4 dell'elenco su Facebook
// chiave = CRON_SECRET. Si va a blocchi per non superare il tempo massimo della funzione.
import { account, graph } from "./pubblica.js";

const campi = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url}";

async function postInstagram(ig) {
  const tutti = [];
  let dopo = null;
  for (let pagina = 0; pagina < 20; pagina++) {
    const r = await graph(`${ig}/media`, { fields: campi, limit: "50", ...(dopo ? { after: dopo } : {}) }, "GET");
    tutti.push(...(r.data || []));
    dopo = r.paging?.cursors?.after;
    if (!r.paging?.next || !dopo) break;
  }
  return tutti.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
}

const secondi = (iso) => String(Math.floor(new Date(iso).getTime() / 1000));

async function ripubblica(pagina, m) {
  const message = m.caption || "";
  const backdated_time = secondi(m.timestamp);
  if (m.media_type === "IMAGE") {
    return (await graph(`${pagina}/photos`, { url: m.media_url, message, backdated_time })).post_id;
  }
  if (m.media_type === "CAROUSEL_ALBUM") {
    const foto = (m.children?.data || []).filter((c) => c.media_type === "IMAGE");
    if (!foto.length) throw new Error("carosello senza foto");
    const ids = [];
    for (const c of foto.slice(0, 10)) ids.push((await graph(`${pagina}/photos`, { url: c.media_url, published: "false" })).id);
    const p = { message, backdated_time };
    ids.forEach((id, i) => { p[`attached_media[${i}]`] = { media_fbid: id }; });
    return (await graph(`${pagina}/feed`, p)).id;
  }
  if (m.media_type === "VIDEO") {
    return (await graph(`${pagina}/videos`, { file_url: m.media_url, description: message, backdated_post: { backdated_time, backdated_time_granularity: "min" } })).id;
  }
  throw new Error(`tipo ${m.media_type} non gestito`);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.META_PAGE_TOKEN) return res.status(200).json({ errore: "META_PAGE_TOKEN non c'è" });
  try {
    const { pagina, ig } = await account();
    const post = await postInstagram(ig);
    const autorizzato = !!process.env.CRON_SECRET && req.query.chiave === process.env.CRON_SECRET;
    if (!autorizzato) {
      return res.status(200).json({ totale: post.length, post: post.map((m, i) => ({ n: i, data: m.timestamp, tipo: m.media_type, foto: m.children?.data?.length || undefined, testo: (m.caption || "").slice(0, 90), link: m.permalink })) });
    }
    const da = Math.max(0, Number(req.query.da) || 0), quanti = Math.min(10, Math.max(1, Number(req.query.quanti) || 5));
    const fatto = [];
    for (let i = da; i < Math.min(post.length, da + quanti); i++) {
      try { fatto.push({ n: i, data: post[i].timestamp, facebook: await ripubblica(pagina, post[i]) }); }
      catch (e) { fatto.push({ n: i, data: post[i].timestamp, errore: e.message }); }
    }
    return res.status(200).json({ totale: post.length, fatto, prossimo: da + quanti < post.length ? da + quanti : null });
  } catch (e) {
    return res.status(502).json({ errore: e.message });
  }
}

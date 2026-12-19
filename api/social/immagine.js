// Le immagini da pubblicare, in JPEG, sempre ricalcolate dai dati del sito:
//   /api/social/immagine?tipo=copertina&data=2026-12-18        copertina del carosello del weekend (4:5)
//   /api/social/immagine?tipo=evento&n=1&data=2026-12-18       slide n del carosello (un evento)
//   /api/social/immagine?tipo=riepilogo&data=2026-12-18        penultima slide: gli eventi per giorno
//   /api/social/immagine?tipo=segnala&data=2026-12-18          ultima slide: foto e "Hai un evento da segnalarci?"
//   /api/social/immagine?tipo=oggi&n=1&data=2026-12-20          storia "Oggi" con la slide dell'evento n di quel giorno
//   /api/social/immagine?tipo=storia-weekend&data=2026-12-18   la copertina come storia (9:16)
//   /api/social/immagine?tipo=cantina&data=2026-12-18          storia "La cantina del giorno" (9:16)
//   /api/social/immagine?tipo=cantina&formato=post&data=…      la stessa in 4:5, per Facebook
//   /api/social/immagine?tipo=oroscopo&n=0..13                 carosello dell'oroscopo del vino (copertina, un segno per slide, chiusura)
//   /api/social/immagine?tipo=detto&data=2026-12-18            storia "Il detto del giorno" (9:16), dal lunario del sito
// Senza data vale oggi. Instagram scarica queste immagini da qui quando pubblichiamo.
import { giornoRoma, valido } from "../../src/social/piano.js";
import { lunario } from "../../src/lunario.js";
import { immagineCopertina, immagineEvento, immagineOggi, immagineCantina, immagineSegnala, immagineDetto, immagineOroscopoCopertina, immagineOroscopoSegno, immagineOroscopoChiusura, fotoComeDati } from "../_social/grafica.js";
import { weekend, eventiDiOggi, cantinaDi, fotoCantina, fotoDegliEventi, fotoNostra, fotoNoi, FOTO_NOSTRE, origineDi, oroscopoDelMese } from "../_social/dati.js";
import { SEGNI } from "../../src/games/oroscopoData.js";

export default async function handler(req, res) {
  const tipo = String(req.query.tipo || "");
  const g = valido(req.query.data) ? String(req.query.data) : giornoRoma();
  try {
    let buf;
    if (tipo === "copertina" || tipo === "storia-weekend" || tipo === "riepilogo") {
      const ev = await weekend(g);
      if (!ev.length) return res.status(404).send("Nessun evento nel weekend");
      // una miniatura per evento, tutte insieme
      const liste = await fotoDegliEventi(ev.slice(0, 7), origineDi(req), g);
      const miniature = await Promise.all(liste.map(async (l) => {
        for (const u of l) { const f = await fotoComeDati(u, 220, 220); if (f) return f; }
        return null;
      }));
      buf = await immagineCopertina(ev.map((e, i) => ({ ...e, _foto: miniature[i] || null })), g, { storia: tipo === "storia-weekend", finale: tipo === "riepilogo" });
    } else if (tipo === "evento") {
      const ev = await weekend(g);
      const n = Number(req.query.n) || 1;
      const e = ev[n - 1];
      if (!e) return res.status(404).send("Evento non trovato");
      let foto = null;
      const liste = await fotoDegliEventi(ev.slice(0, n), origineDi(req), g);
      for (const u of liste[n - 1]) if ((foto = await fotoComeDati(u, 1080, 470))) break;
      buf = await immagineEvento(e, n, ev.length, e._ig, foto);
    } else if (tipo === "oggi") {
      // storia "Oggi": la slide dell'evento n di oggi
      const ev = await eventiDiOggi(g);
      const n = Number(req.query.n) || 1;
      const e = ev[n - 1];
      if (!e) return res.status(404).send("Nessun evento oggi");
      let foto = null;
      const liste = await fotoDegliEventi(ev.slice(0, n), origineDi(req), g);
      for (const u of liste[n - 1]) if ((foto = await fotoComeDati(u, 1080, 470))) break;
      buf = await immagineOggi(e, e._ig, foto);
    } else if (tipo === "segnala") {
      buf = await immagineSegnala(await fotoComeDati(fotoNoi(origineDi(req), Math.floor(Date.parse(g) / (7 * 864e5))), 1080, 1350));
    } else if (tipo === "oroscopo") {
      // n=0 copertina, n=1..12 un segno per slide (dall'Ariete ai Pesci), n=13 chiusura
      const m = oroscopoDelMese();
      const n = Number(req.query.n) || 0;
      if (n === 0) buf = await immagineOroscopoCopertina(m, await fotoComeDati(fotoNostra(origineDi(req), "", 5), 1080, 1350));
      else if (n <= 12) buf = await immagineOroscopoSegno(SEGNI[n - 1], m, SEGNI);
      else buf = await immagineOroscopoChiusura(await fotoComeDati(fotoNostra(origineDi(req), "", 2), 1080, 1350));
    } else if (tipo === "detto") {
      // a mezzogiorno di quel giorno, così la data è giusta anche a cavallo della mezzanotte
      const l = lunario(new Date(`${g}T12:00:00`));
      const giorni = Math.floor(Date.parse(g) / 864e5) || 0;
      // due giorni a settimana, al posto del lunario, chiediamo una segnalazione (asciutta)
      const dow = new Date(`${g}T12:00:00Z`).getUTCDay();
      const piede = { 1: "Una cantina da segnalarci? Scrivici in DM o dall'app", 3: "Un'enoteca da segnalarci? Scrivici in DM o dall'app" }[dow];
      // un paesaggio diverso ogni giorno (il testo sta al centro: le foto con noi le usiamo nella chiusura del carosello)
      const foto = `${origineDi(req)}/img/social/${(giorni % FOTO_NOSTRE) + 1}.jpg`;
      buf = await immagineDetto(l, await fotoComeDati(foto, 1080, 1920), piede);
    } else if (tipo === "cantina") {
      const c = await cantinaDi(g);
      if (!c) return res.status(404).send("Nessuna cantina");
      const storia = req.query.formato !== "post";
      let foto = null;
      for (const u of fotoCantina(c, origineDi(req))) if ((foto = await fotoComeDati(u, 1080, storia ? 980 : 640))) break;
      buf = await immagineCantina(c, foto, { storia });
    } else {
      return res.status(400).send("tipo: copertina, evento, riepilogo, segnala, storia-weekend, cantina, detto, oroscopo");
    }
    res.setHeader("Content-Type", "image/jpeg");
    // la stessa data dà sempre la stessa immagine: Vercel la tiene in memoria qualche ora
    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    return res.status(200).send(buf);
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).send(`Errore: ${err.message}`);
  }
}

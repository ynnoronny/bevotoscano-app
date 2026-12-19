// bevotoscano.com/cantina-del-giorno: porta sempre alla scheda della cantina di oggi,
// la stessa della storia su Instagram e della Home. È il link fisso della bio di Instagram.
import { giornoRoma } from "../src/social/piano.js";
import { cantinaPercorso } from "../src/seo.js";
import { cantinaDi } from "./_social/dati.js";

export default async function handler(req, res) {
  let dove = "/cantine";
  try {
    const c = await cantinaDi(giornoRoma());
    if (c) dove = `/${cantinaPercorso(c)}`;
  } catch { /* senza dati, l'elenco delle cantine */ }
  res.setHeader("Cache-Control", "public, s-maxage=600");
  res.writeHead(302, { Location: dove });
  res.end();
}

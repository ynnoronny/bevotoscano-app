// Il cron del pomeriggio: pubblica solo la storia "Il detto del giorno".
// È un indirizzo a sé (senza ?solo=detto nel cron), così il cron di Vercel non dipende dai parametri.
import pubblica from "./pubblica.js";

export default function handler(req, res) {
  req.query = { ...(req.query || {}), solo: "detto" };
  return pubblica(req, res);
}

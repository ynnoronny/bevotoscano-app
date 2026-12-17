// Copia di src/eventi/firma.js (le Edge Functions non vedono src/): se cambi la firma, aggiorna anche questa.
// Firma di info@bevotoscano.com e trasformazione del testo semplice in una mail HTML.
// Stessa firma del file da incollare in Aruba Webmail (notes/invito-beta/firma-info.html).

export const FIRMA_TESTO = `--
Ronny Bellagotti
Bevotoscano · Il vino da vivere
Il punto d'incontro tra te e il vino toscano
bevotoscano.com | Instagram @bevotoscano | info@bevotoscano.com`;

export const FIRMA_HTML = `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Georgia,'Times New Roman',serif;color:#432543;border-collapse:collapse;margin-top:18px">
  <tr>
    <td style="padding:0 14px 0 0;vertical-align:middle;border-right:2px solid #8B2E3C">
      <a href="https://bevotoscano.com" style="text-decoration:none"><img src="https://bevotoscano.com/icone/icona-192.png" width="64" height="64" alt="Bevotoscano" style="display:block;border:0;border-radius:12px"></a>
    </td>
    <td style="padding:0 0 0 14px;vertical-align:middle;line-height:1.45">
      <div style="font-size:16px;font-weight:bold;color:#432543">Ronny Bellagotti</div>
      <div style="font-size:15px;font-weight:bold;color:#432543">Bevotoscano <span style="font-weight:normal;font-style:italic;color:#8B2E3C">· Il vino da vivere</span></div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#6b5a6b;padding-top:2px">Il punto d'incontro tra te e il vino toscano</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;padding-top:6px">
        <a href="https://bevotoscano.com" style="color:#432543;text-decoration:none;font-weight:bold">bevotoscano.com</a>
        <span style="color:#b9a9b9">&nbsp;|&nbsp;</span>
        <a href="https://www.instagram.com/bevotoscano/" style="color:#432543;text-decoration:none">Instagram @bevotoscano</a>
        <span style="color:#b9a9b9">&nbsp;|&nbsp;</span>
        <a href="mailto:info@bevotoscano.com" style="color:#432543;text-decoration:none">info@bevotoscano.com</a>
      </div>
    </td>
  </tr>
</table>`;

const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const A = 'style="color:#8B2E3C"';
// bevotoscano.com/… e @bevotoscano diventano link cliccabili
const link = (t) => t
  .replace(/(?<![@\w.])bevotoscano\.com(\/[\w/-]*)?/g, (m, p = "") => `<a href="https://bevotoscano.com${p}" ${A}>${m}</a>`)
  .replace(/(^|[\s(])@bevotoscano\b/g, `$1<a href="https://www.instagram.com/bevotoscano/" ${A}>@bevotoscano</a>`);

// Paragrafi separati da una riga vuota; le righe che iniziano con "- " diventano un elenco.
export function testoInHtml(testo) {
  const blocchi = String(testo || "").trim().split(/\n\s*\n/).map((b) => {
    const righe = b.split("\n");
    if (righe.every((r) => /^\s*[-•]\s+/.test(r))) {
      return `<ul style="margin:0 0 14px;padding-left:22px">${righe.map((r) => `<li style="margin-bottom:6px">${link(esc(r.replace(/^\s*[-•]\s+/, "")))}</li>`).join("")}</ul>`;
    }
    return `<p style="margin:0 0 14px">${righe.map((r) => link(esc(r))).join("<br>")}</p>`;
  });
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#2b2230">${blocchi.join("\n")}${FIRMA_HTML}</div>`;
}

// "Carlo Sarti, direttore commerciale" → "Buongiorno Carlo"; "Irene, Margherita" → "Buongiorno Irene e Margherita".
// Le parti che iniziano in minuscolo sono ruoli, non nomi.
export function saluto(referente) {
  const nomi = String(referente || "").split(",").map((p) => p.trim().split(/\s+/)[0]).filter((n) => /^\p{Lu}/u.test(n || ""));
  if (!nomi.length) return "Buongiorno";
  return `Buongiorno ${nomi.length > 1 ? `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}` : nomi[0]}`;
}

// Mette i valori al posto dei segnaposto {saluto} {nome} {link} {titolo} {data}.
export const compila = (modello, valori) => {
  const metti = (t) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => (valori[k] != null ? String(valori[k]) : m));
  return { oggetto: metti(modello.oggetto), testo: metti(modello.testo) };
};

// Segnaposti rimasti: [NOME DELL'EVENTO] scritto a mano o {link} senza valore.
export const SEGNAPOSTO = /\[[A-ZÀ-Ü' ]+\]|\{\w+\}/;

// Il primo indirizzo valido, escluse le caselle di Bevotoscano (admin@ è il segnaposto degli eventi inseriti a mano).
export function primaEmail(t) {
  const m = String(t || "").match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [];
  return m.find((x) => !/@bevotoscano\.com$/i.test(x)) || "";
}

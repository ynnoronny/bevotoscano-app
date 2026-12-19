// Le foto rimpicciolite prima di arrivare al telefono.
// Le foto delle cantine vengono dai loro siti e spesso sono enormi (anche 2-5 MB, 2560 px):
// per una scheda larga come lo schermo ne basta una da 640 px, che pesa 50-100 KB.
// Le rimpicciolisce Vercel (vedi "images" in vercel.json), che le converte in WebP
// e le tiene da parte un mese: il sito della cantina viene letto una volta sola.
// In sviluppo (npm run dev) Vercel non c'è: lì restano le foto originali.
export const LARGHEZZE = [320, 640, 960, 1280];

export function piccola(url, w = 640) {
  if (!url || !import.meta.env.PROD) return url;
  // la foto presa dal sito della cantina: la funzione la trova e la manda già rimpicciolita
  if (url.startsWith("/api/foto-cantina")) return `${url}&w=${w}`;
  if (/^https?:\/\//i.test(url) || url.startsWith("/img/")) return `/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=70`;
  return url;
}

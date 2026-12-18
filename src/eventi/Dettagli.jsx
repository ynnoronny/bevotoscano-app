import Link from "../Link.jsx";
import { cantinaPercorso } from "../seo.js";
import { trovaCantina } from "../fasce.js";

// I vini e le aziende citati in una notizia. Sta in un file a parte perché lo usa anche il blog:
// così la pagina pubblica non deve scaricare tutto il pannello dello scanner (AdminScanner.jsx).
export function Dettagli({ d, cantine }) {
  const righe = Array.isArray(d) ? d.filter((r) => r && (r.vino || r.azienda)) : [];
  if (!righe.length) return null;
  return (
    <ul className="notizia-dettagli">
      {righe.map((r, i) => (
        <li key={i}>
          <b>{r.vino}{r.vino && r.azienda && " · "}<NomeAzienda nome={r.azienda} cantine={cantine} /></b>
          {(r.comune || r.punteggio != null || r.riconoscimento) && (
            <span>{[r.comune, r.punteggio != null && `${r.punteggio} punti`, r.riconoscimento].filter(Boolean).join(" · ")}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function NomeAzienda({ nome, cantine }) {
  const c = nome && cantine && trovaCantina(nome, cantine);
  if (!c) return nome || null;
  return <Link className="link" to={cantinaPercorso(c)}>{nome}</Link>;
}

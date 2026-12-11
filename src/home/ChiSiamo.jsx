import { INSTAGRAM_URL, CONTACT_EMAIL, TEAM } from "../data.js";
import Link from "../Link.jsx";

// La pagina "Chi siamo" (bevotoscano.com/chi-siamo): chi c'è dietro Bevotoscano.
// Si arriva dal link in fondo alle pagine. Nomi e testi del team stanno in data.js (TEAM).
export default function ChiSiamo() {
  return (
    <div className="page shell-pagina chi-siamo">
      <p className="eyebrow">Chi siamo</p>
      <h1 className="page-title">Il punto d'incontro tra te e il vino toscano</h1>
      <p>
        Bevotoscano nasce a Terricciola, Città del Vino sulle colline pisane: un paese con più di venti
        aziende agricole, spesso attraversato e raramente vissuto. Da qui raccontiamo gli eventi del vino,
        le piccole cantine e le persone che il vino lo fanno, anche per chi arriva senza auto.
      </p>
      <div className="chi-team">
        {TEAM.map((p) => (
          <article key={p.nome} className="card chi-persona">
            <span className="chi-avatar" aria-hidden="true">{p.iniziali}</span>
            <div>
              <strong className="chi-nome">{p.nome}</strong>
              <small className="chi-ruolo">{p.ruolo}</small>
              <p className="muted">{p.testo}</p>
            </div>
          </article>
        ))}
      </div>
      <section className="card chi-contatti">
        <strong>Scrivici</strong>
        <p className="muted">Hai una cantina, organizzi un evento o vuoi solo dirci la tua? Ti rispondiamo noi, non un bot.</p>
        <div className="chi-link">
          <a className="btn btn--primary" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          <a className="btn btn--outline" href={INSTAGRAM_URL} target="_blank" rel="noopener">Instagram</a>
        </div>
        <p className="muted chi-segnala">Per un evento c'è la pagina <Link to="segnala">Segnala</Link>: è gratis.</p>
      </section>
    </div>
  );
}

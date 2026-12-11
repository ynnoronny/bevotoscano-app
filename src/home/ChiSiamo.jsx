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
        Bevotoscano nasce da un'intuizione semplice: il vino non è solo un prodotto, ma un modo per abitare
        un territorio. L'abbiamo ideato in due, con profili diversi ma la stessa passione: scoprire e
        condividere lo spirito autentico dei luoghi, quello che si respira tra i filari, si assaggia nei
        calici e si racconta tra produttori e viaggiatori.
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
      <h2 className="chi-titoletto">Un'idea nata tra le vigne</h2>
      <p>
        Tutto è partito da una mappa delle cantine di Terricciola: un borgo di appena 4.500 abitanti, ma
        con 22 aziende che fanno vino. Una mappa semplice, pensata per far fermare i turisti che qui
        venivano solo a dormire e trasformare un pernottamento di passaggio in una giornata tra le colline.
        Ha funzionato, e ci ha mostrato una strada: la bellezza può ridistribuire il turismo, se la rendi accessibile.
      </p>
      <p>
        Oggi Bevotoscano allarga quello schema a tutta la Toscana, partendo dalle relazioni prima che
        dalla tecnologia: eventi del vino, piccole cantine e le persone che il vino lo fanno.
      </p>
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

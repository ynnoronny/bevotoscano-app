import { useEffect, useState } from "react";
import { salvaContatto, modelliMail, salvaModello, risposteLette, online } from "./api.js";
import { contattiCrm, aggiornaCache, controllaRisposte } from "./crm.js";
import { fmtData } from "./shared.js";
import { testoInHtml, compila, saluto, SEGNAPOSTO } from "./firma.js";
import { mandaMail, dimenticaModelli } from "./avvisi.js";

// CRM: le persone con cui siamo in contatto (cantine, enoteche, organizzatori di eventi), più i modelli delle mail.
// Ci si entra a mano, dal pulsante "＋ CRM" su cantine/enoteche/eventi, o da soli rispondendo a info@ (vedi crm.js).
// Le mail partono da info@ (funzione "posta") con la firma; si possono anche copiare per Aruba Webmail.

const TIPI = { cantina: "Cantina", enoteca: "Enoteca", evento: "Evento", altro: "Altro" };
const ORIGINI = { manuale: "Inserito da te", archivio: "Dall'archivio", evento: "Da un evento", risposta: "Ha risposto a una nostra mail" };
// Da rispondere: ha scritto dopo la nostra ultima risposta, e non è una risposta automatica (fuori ufficio, chiusure).
const daRispondere = (c, x) => !!c.risposta_il && (!c.risposto_il || c.risposto_il < c.risposta_il) && !x?.automatica;
const modificato = (x) => x?.esito && !/^niente|risposta automatica|solo auguri/i.test(x.esito);
const VISTE = {
  rispondere: ["✉️ Da rispondere", daRispondere],
  da_fare: ["Da contattare", (c) => !c.contattato_il && !c.risposta_il],
  fatti: ["Contattati", (c) => c.contattato_il && !c.risposta_il],
  risposte: ["Hanno risposto", (c) => c.risposta_il],
  interessanti: ["⭐ Da tenere d'occhio", (c) => c.interessante],
  tutti: ["Tutti", () => true],
};
const VUOTO = { interessante: false, opportunita: "", tipo: "cantina", cantina: "", referente: "", comune: "", provincia: "", indirizzo: "", email: "", telefoni: "", instagram: "", sito: "", fonte: "", note: "", contattato_il: null };

// Solo per la modalità prova senza database: i modelli veri stanno nella tabella modelli_mail.
const MODELLI_PROVA = [
  { chiave: "invito_beta", nome: "Invito alla beta", oggetto: "Da Marianna di Bevotoscano: vi va di provare la nostra app?", testo: "{saluto},\n\nsono Ronny di Bevotoscano. A Mare di Vino e di Gusto avete conosciuto Marianna.\n\n- aprite bevotoscano.com\n- inserite la vostra cantina da bevotoscano.com/segnala/cantina\n\nSeguiteci su Instagram: @bevotoscano.\n\nA presto,\nRonny", automatico: false },
  { chiave: "cantina_aggiunta", nome: "Cantina aggiunta all'app", oggetto: "{nome} è su Bevotoscano", testo: "{saluto},\n\nabbiamo aggiunto {nome}: {link}\n\nA presto,\nRonny", automatico: true },
  { chiave: "evento_pubblicato", nome: "Evento pubblicato", oggetto: "Il vostro evento è su Bevotoscano: {titolo}", testo: "{saluto},\n\nabbiamo pubblicato \"{titolo}\" ({data}): {link}\n\nA presto,\nRonny", automatico: true },
];
const AUTOMATICI = { cantina_aggiunta: "quando approvi una cantina o un'enoteca con email", evento_pubblicato: "quando pubblichi un evento con l'email dell'organizzatore" };
const LIBERA = { chiave: "", nome: "Mail libera", oggetto: "", testo: "{saluto},\n\n\n\nA presto,\nRonny" };

const valoriContatto = (c) => ({ saluto: saluto(c.referente), nome: c.cantina, ...(c.attore_id ? { link: `bevotoscano.com/cantine/${c.attore_id}` } : {}) });
const oggi = () => new Date().toISOString().slice(0, 10);
const giorno = (iso) => (iso ? iso.slice(0, 10) : "");
const sito = (u) => (/^https?:\/\//.test(u) ? u : `https://${u}`);
const tel = (t) => t.replace(/[^\d+]/g, "");

async function copia(testo) {
  try { await navigator.clipboard.writeText(testo); return true; } catch { prompt("Copia da qui:", testo); return false; }
}

export default function Produttori({ onEsci }) {
  const [lista, setLista] = useState(null);
  const [modelli, setModelli] = useState(online() ? null : MODELLI_PROVA);
  const [err, setErr] = useState("");
  const [vista, setVista] = useState("rispondere");
  const [cerca, setCerca] = useState("");
  const [modifica, setModifica] = useState(null);
  const [scrivi, setScrivi] = useState(null);
  const [copiato, setCopiato] = useState("");
  const guasto = (e) => (e.message === "sessione" ? onEsci() : setErr(e.message));

  // cosa ha cambiato Claude leggendo le loro risposte (l'ultima per contatto)
  const [letture, setLetture] = useState({});
  useEffect(() => {
    // l'ultima risposta di ognuno (la lista arriva dalla più recente)
    risposteLette().then((l) => setLetture(Object.fromEntries([...(l || [])].reverse().map((r) => [r.contatto_id, r])))).catch(() => {});
  }, []);
  const [tipo, setTipo] = useState("");
  const [nota, setNota] = useState("");
  useEffect(() => {
    contattiCrm().then((l) => {
      setLista(l);
      // chi ha risposto a info@ entra (o si aggiorna) da solo
      if (!online()) return;
      risposte(false);
    }).catch((e) => { setLista([]); guasto(e); });
  }, []);
  // chi ha risposto a info@ entra (o si aggiorna) nel CRM; col tasto "Aggiorna" lo dice anche se non c'è niente di nuovo
  const [controllo, setControllo] = useState(false);
  const risposte = (aMano) => {
    setNota("Controllo le risposte arrivate su info@…"); setControllo(true);
    controllaRisposte()
      .then((r) => { if (r.lista) setLista(r.lista); setNota(r.nuove ? `↩ ${r.nuove === 1 ? "Una nuova risposta" : `${r.nuove} nuove risposte`} su info@: le trovi in «Hanno risposto».` : aMano ? `Nessuna risposta nuova su info@ (controllato alle ${new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}).` : ""); })
      .catch((e) => (e.message === "sessione" ? onEsci() : setNota(`Non riesco a controllare le risposte: ${e.message}`)))
      .finally(() => setControllo(false));
  };
  useEffect(() => { if (lista) aggiornaCache(lista); }, [lista]);
  useEffect(() => { if (online()) modelliMail().then(setModelli).catch((e) => { setModelli([]); guasto(e); }); }, []);

  const salva = async (c) => {
    setErr("");
    try {
      const r = await salvaContatto(c);
      setLista((l) => (c.id ? l.map((x) => (x.id === c.id ? r : x)) : [...l, r]));
      return true;
    } catch (e) { guasto(e); return false; }
  };
  // ⭐ realtà che potrebbero lavorare con noi in futuro (es. eventi in prevendita su Bevotoscano)
  const stella = (c) => {
    if (c.interessante) return confirm(`Togliere ${c.cantina} da «Da tenere d'occhio»?`) && salva({ id: c.id, interessante: false });
    const perche = prompt("Perché ci interessa? (facoltativo, es. «fanno eventi, proporre la prevendita»)", c.opportunita || "");
    if (perche === null) return;
    salva({ id: c.id, interessante: true, opportunita: perche.trim() || c.opportunita || null });
  };
  const segna = (c, data) => salva({ id: c.id, contattato_il: data ? new Date(`${data}T12:00:00`).toISOString() : null });
  const fatto = (chiave) => { setCopiato(chiave); setTimeout(() => setCopiato((k) => (k === chiave ? "" : k)), 2000); };
  const invito = (modelli || []).find((m) => m.chiave === "invito_beta");
  const copiaInvito = async (c) => {
    if (!invito) return;
    const { testo } = compila(invito, valoriContatto(c));
    if (SEGNAPOSTO.test(testo) && !confirm("Nel testo c'è ancora un segnaposto. Copiarlo lo stesso?")) return;
    if (await copia(testo)) fatto(`t${c.id}`);
  };

  if (scrivi) {
    return <Scrivi c={scrivi} modelli={modelli || []} onAnnulla={() => setScrivi(null)} onSessione={onEsci}
      lettura={letture[scrivi.id]} rispondi={daRispondere(scrivi, letture[scrivi.id])}
      onInviata={async () => { await salva({ id: scrivi.id, contattato_il: new Date().toISOString(), risposto_il: new Date().toISOString() }); setScrivi(null); }} />;
  }
  if (modifica) {
    return <Scheda iniziale={modifica} onAnnulla={() => setModifica(null)} onSalva={async (c) => (await salva(c)) && setModifica(null)} err={err} />;
  }

  const tutte = lista || [];
  const q = cerca.trim().toLowerCase();
  const delTipo = tutte.filter((c) => !tipo || (c.tipo || "cantina") === tipo);
  const conta = (v) => delTipo.filter((c) => VISTE[v][1](c, letture[c.id])).length;
  const visibili = delTipo
    .filter((c) => (VISTE[vista]?.[1] || (() => true))(c, letture[c.id]))
    .sort((a, b) => String(b.risposta_il || "").localeCompare(String(a.risposta_il || "")))
    .filter((c) => !q || `${c.cantina} ${c.referente || ""} ${c.comune || ""} ${c.email || ""}`.toLowerCase().includes(q));

  return (
    <>
      <h1 className="page-title">CRM</h1>
      <p className="muted">Le persone con cui siamo in contatto: cantine, enoteche e organizzatori di eventi, anche se non sono ancora nell'app. Con <b>☆ Segna</b> metti da parte chi potrebbe lavorare con noi in futuro (li trovi in «Da tenere d'occhio»). Quando qualcuno risponde, Claude legge la mail e aggiorna da solo la scheda. Ci entrano con «＋ CRM» dalle schede di Cantine qualificate, Archivio ed Eventi, con «+ Aggiungi contatto», oppure da sole quando rispondono a una nostra mail su info@. <b>Scrivi</b> manda una mail da info@bevotoscano.com con la firma, partendo da un modello o da zero; ne salva una copia in Inviate e spunta <b>Contattato</b> con la data.</p>
      <div className="chips">
        {Object.entries(VISTE).map(([k, [l]]) => (
          <button key={k} className={`chip ${vista === k ? "chip--on" : ""}`} onClick={() => setVista(k)}>{l} ({conta(k)})</button>
        ))}
        <button className={`chip ${vista === "modelli" ? "chip--on" : ""}`} onClick={() => setVista("modelli")}>✉️ Modelli mail</button>
        <button className="chip" onClick={() => setModifica({ ...VUOTO })}>+ Aggiungi contatto</button>
        {online() && <button className="chip" disabled={controllo} onClick={() => risposte(true)}>{controllo ? "Controllo…" : "↻ Aggiorna risposte"}</button>}
      </div>
      {err && <p className="error">{err}</p>}
      {nota && <p className="admin-nota">{nota}</p>}
      {vista === "modelli" ? <Modelli modelli={modelli} onCambiato={(m) => { setModelli((l) => l.map((x) => (x.chiave === m.chiave ? m : x))); dimenticaModelli(); }} onErrore={guasto} /> : (
        <>
          <div className="admin-filtri">
            <input className="input" placeholder="Cerca nome, persona, comune" value={cerca} onChange={(e) => setCerca(e.target.value)} />
            <select className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Tutti i tipi</option>
              {Object.entries(TIPI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {!lista && <p className="muted">Carico…</p>}
          {lista && visibili.length === 0 && <p className="muted">{vista === "da_fare" ? "Nessuno da contattare: tutti sentiti." : vista === "rispondere" ? "Nessuna risposta in attesa." : "Niente qui."}</p>}
          <div className="list">
            {visibili.map((c) => (
              <article key={c.id} className="card stack">
                <div className="admin-testa">
                  <span className="admin-origine">{TIPI[c.tipo] || "Cantina"}</span>
                  <span className={`admin-origine ${c.contattato_il ? "admin-verifica--ok" : ""}`}>{c.contattato_il ? `Contattato il ${fmtData(c.contattato_il, false)}` : "Da contattare"}</span>
                  <small className="evento-data">{[c.comune, c.provincia && `(${c.provincia})`].filter(Boolean).join(" ")}</small>
                </div>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong className="evento-titolo">{c.cantina}</strong>
                  <button className="link" title={c.interessante ? "Da tenere d'occhio: tocca per togliere" : "Segna da tenere d'occhio"} onClick={() => stella(c)}>{c.interessante ? "⭐ Da tenere d'occhio" : "☆ Segna"}</button>
                </div>
                {c.interessante && c.opportunita && <p className="admin-nota">⭐ {c.opportunita}</p>}
                {c.risposta_il && <p className="admin-nota">↩ Ha risposto il {fmtData(c.risposta_il)}{c.risposta_oggetto ? `: «${c.risposta_oggetto}»` : ""}. La mail è in Posta info@.</p>}
                {modificato(letture[c.id]) && <p className="admin-nota admin-nota--chiara">✏️ <b>Abbiamo modificato la scheda</b> con la loro risposta del {fmtData(letture[c.id].data || letture[c.id].letta_il, false)}: {letture[c.id].esito}. Diglielo quando rispondi.</p>}
                {letture[c.id] && !modificato(letture[c.id]) && letture[c.id].esito && <p className="admin-nota admin-nota--chiara">Claude ha letto la risposta: {letture[c.id].esito}.</p>}
                {letture[c.id] && !letture[c.id].letta_il && <p className="admin-nota admin-nota--chiara">Claude legge la risposta stanotte e aggiorna la scheda.</p>}
                <dl className="admin-qualifica">
                  {c.referente && <><dt>Referente</dt><dd>{c.referente}</dd></>}
                  {c.email && <><dt>Email</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a> <button className="link" onClick={async () => (await copia(c.email)) && fatto(`e${c.id}`)}>{copiato === `e${c.id}` ? "copiata ✓" : "copia"}</button></dd></>}
                  {c.telefoni && <><dt>Telefono</dt><dd>{c.telefoni.split(",").map((t, i) => <span key={i}>{i > 0 && ", "}<a className="link" href={`tel:${tel(t)}`}>{t.trim()}</a></span>)}</dd></>}
                  {c.instagram && <><dt>Instagram</dt><dd><a className="link" href={`https://www.instagram.com/${c.instagram.replace(/^@/, "")}/`} target="_blank" rel="noopener">@{c.instagram.replace(/^@/, "")} ↗</a></dd></>}
                  {c.sito && <><dt>Sito</dt><dd><a className="link" href={sito(c.sito)} target="_blank" rel="noopener">{c.sito} ↗</a></dd></>}
                  {c.indirizzo && <><dt>Indirizzo</dt><dd>{c.indirizzo}</dd></>}
                  {c.fonte && <><dt>Da dove</dt><dd>{c.fonte}</dd></>}
                  {c.origine && c.origine !== "manuale" && <><dt>Entrato</dt><dd>{ORIGINI[c.origine] || c.origine}</dd></>}
                  {c.attore_id && <><dt>Nell'app</dt><dd><a className="link" href={`/cantine/${c.attore_id}`} target="_blank" rel="noopener">Scheda ↗</a></dd></>}
                </dl>
                {c.note && <p className="admin-nota admin-nota--chiara">{c.note}</p>}
                <div className="row">
                  <label className="admin-check">
                    <input type="checkbox" checked={!!c.contattato_il} onChange={(e) => (e.target.checked ? segna(c, oggi()) : confirm("Togliere la spunta di contattato?") && segna(c, null))} />
                    Contattato
                  </label>
                  {c.contattato_il && <input className="input" type="date" style={{ maxWidth: 170 }} value={giorno(c.contattato_il)} max={oggi()} onChange={(e) => e.target.value && segna(c, e.target.value)} />}
                  {c.email && daRispondere(c, letture[c.id]) && <button className="btn btn--primary" onClick={() => setScrivi(c)}>Rispondi</button>}
                  {daRispondere(c, letture[c.id]) && <button className="link" onClick={() => salva({ id: c.id, risposto_il: new Date().toISOString() })}>Non serve rispondere</button>}
                  {c.email && !daRispondere(c, letture[c.id]) && <button className="btn btn--primary" onClick={() => setScrivi(c)}>Scrivi</button>}
                  {c.email && invito && <button className="link" onClick={() => copiaInvito(c)}>{copiato === `t${c.id}` ? "Invito copiato ✓" : "Copia invito"}</button>}
                  <button className="link" onClick={() => setModifica(c)}>Modifica</button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}

// I modelli delle mail, modificabili: valgono per tutti i dispositivi (tabella modelli_mail).
function Modelli({ modelli, onCambiato, onErrore }) {
  if (!modelli) return <p className="muted">Carico…</p>;
  return (
    <>
      <p className="muted">Nei testi puoi usare <code>{"{saluto}"}</code> (Buongiorno Carlo, o Buongiorno se non c'è un nome), <code>{"{nome}"}</code> (cantina o organizzatore), <code>{"{link}"}</code> (la pagina nell'app), e per gli eventi <code>{"{titolo}"}</code> e <code>{"{data}"}</code>. Una riga vuota separa i paragrafi, le righe che iniziano con "- " diventano un elenco. La firma si aggiunge da sola.</p>
      <div className="list">{modelli.map((m) => <Modello key={m.chiave} m={m} onCambiato={onCambiato} onErrore={onErrore} />)}</div>
    </>
  );
}

function Modello({ m, onCambiato, onErrore }) {
  const [v, setV] = useState(m);
  const [stato, setStato] = useState("");
  const cambiato = v.oggetto !== m.oggetto || v.testo !== m.testo || v.automatico !== m.automatico;
  const salva = async (campi = v) => {
    setStato("Salvo…");
    try {
      const nuovo = { oggetto: campi.oggetto, testo: campi.testo, automatico: campi.automatico };
      if (online()) await salvaModello(m.chiave, nuovo);
      onCambiato({ ...m, ...nuovo });
      setStato("Salvato ✓");
    } catch (e) { setStato(""); onErrore(e); }
  };
  return (
    <details className="card">
      <summary><b>{m.nome}</b>{AUTOMATICI[m.chiave] && <small className="muted"> · {m.automatico ? "parte da sola" : "spenta"}</small>}</summary>
      <div className="stack form" style={{ marginTop: 10 }}>
        {AUTOMATICI[m.chiave] && (
          <label className="admin-check">
            <input type="checkbox" checked={!!v.automatico} onChange={(e) => setV((x) => ({ ...x, automatico: e.target.checked }))} />
            Parte da sola {AUTOMATICI[m.chiave]} (una volta sola per ognuno)
          </label>
        )}
        <input className="input" aria-label="Oggetto" value={v.oggetto} onChange={(e) => { setStato(""); setV((x) => ({ ...x, oggetto: e.target.value })); }} />
        <textarea className="input" rows={16} aria-label="Testo" value={v.testo} onChange={(e) => { setStato(""); setV((x) => ({ ...x, testo: e.target.value })); }} />
        <div className="row">
          <button className="btn btn--primary" disabled={!cambiato || stato === "Salvo…"} onClick={() => salva()}>Salva il modello</button>
          {cambiato && <button className="link" onClick={() => setV(m)}>Annulla le modifiche</button>}
          {stato && <small className="muted">{stato}</small>}
        </div>
      </div>
    </details>
  );
}

function Scheda({ iniziale, onAnnulla, onSalva, err }) {
  const [v, setV] = useState(iniziale);
  const [invio, setInvio] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const campi = [
    ["cantina", "Nome (cantina, enoteca, organizzatore) *"], ["referente", "Referente (es. Carlo Sarti, direttore commerciale)"], ["email", "Email"],
    ["telefoni", "Telefoni (separati da virgola)"], ["comune", "Comune"], ["provincia", "Provincia (sigla)"], ["indirizzo", "Indirizzo"],
    ["instagram", "Instagram (senza @)"], ["sito", "Sito"], ["fonte", "Dove li abbiamo conosciuti"],
  ];
  return (
    <form className="stack form" onSubmit={async (e) => {
      e.preventDefault();
      if (!v.cantina.trim()) return;
      setInvio(true);
      const pulito = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" ? x.trim() || null : x]));
      await onSalva(pulito);
      setInvio(false);
    }}>
      <button type="button" className="link" onClick={onAnnulla}>← Torna ai contatti</button>
      <h1 className="section-title">{v.id ? v.cantina : "Nuovo contatto"}</h1>
      <select className="input" aria-label="Tipo" value={v.tipo || "cantina"} onChange={set("tipo")}>
        {Object.entries(TIPI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <label className="admin-check">
        <input type="checkbox" checked={!!v.interessante} onChange={(e) => setV((x) => ({ ...x, interessante: e.target.checked }))} />
        ⭐ Da tenere d'occhio (potrebbe lavorare con noi in futuro)
      </label>
      {v.interessante && <input className="input" placeholder="Perché ci interessa (es. fanno eventi, proporre la prevendita)" value={v.opportunita || ""} onChange={set("opportunita")} />}
      {campi.map(([k, l]) => <input key={k} className="input" placeholder={l} aria-label={l} value={v[k] || ""} onChange={set(k)} required={k === "cantina"} />)}
      <textarea className="input" rows={4} placeholder="Note (cosa vi siete detti, quando richiamare…)" value={v.note || ""} onChange={set("note")} />
      {err && <p className="error">{err}</p>}
      <button className="btn btn--primary" type="submit" disabled={invio}>{invio ? "Salvo…" : "Salva"}</button>
    </form>
  );
}

// La mail parte dalla funzione "posta" (SMTP di Aruba, info@): testo semplice + versione HTML con la firma.

// Una mail a un contatto: da un modello (si può ritoccare) o scritta da zero.
function Scrivi({ c, modelli, onAnnulla, onInviata, onSessione, lettura, rispondi }) {
  const RISPOSTA = { chiave: "risposta", nome: "Risposta", oggetto: `Re: ${String(c.risposta_oggetto || "").replace(/^((re|r|i|fwd?|aw|auto|risposta automatica)\s*:\s*)+/i, "")}`,
    testo: `{saluto},\n\ngrazie per la risposta.${modificato(lettura) ? `\n\nAbbiamo già aggiornato la vostra scheda${c.attore_id ? " ({link})" : ""} con quello che ci avete scritto.` : ""}\n\n\n\nA presto,\nRonny` };
  const scelte = rispondi ? [RISPOSTA, ...modelli, LIBERA] : [...modelli, LIBERA];
  const prepara = (m) => ({ a: c.email || "", chiave: m.chiave, ...compila(m, valoriContatto(c)) });
  const [v, setV] = useState(() => prepara(rispondi ? RISPOSTA : scelte.find((m) => m.chiave === (!c.contattato_il && /marianna/i.test(c.fonte || "") ? "invito_beta" : "")) || LIBERA));
  const [toccata, setToccata] = useState(false);
  const [stato, setStato] = useState("");
  const set = (k) => (e) => { setToccata(true); setV((x) => ({ ...x, [k]: e.target.value })); };
  const scegli = (chiave) => {
    if (toccata && !confirm("Cambiando modello perdi le modifiche fatte a questa mail. Continuare?")) return;
    setToccata(false); setStato("");
    setV((x) => ({ ...prepara(scelte.find((m) => m.chiave === chiave) || LIBERA), a: x.a }));
  };
  const manda = async () => {
    if (!v.a.trim()) return setStato("Manca il destinatario.");
    if (!v.oggetto.trim()) return setStato("Manca l'oggetto.");
    if (SEGNAPOSTO.test(v.testo + v.oggetto)) return setStato("C'è ancora un segnaposto (tra [ ] o { }): completalo prima di inviare. {link} si compila solo se la cantina è già nell'app.");
    if (!confirm(`Inviare la mail a ${v.a.trim()}?`)) return;
    setStato("Invio…");
    try {
      const r = await mandaMail({ a: v.a.trim(), oggetto: v.oggetto, testo: v.testo });
      alert(r.salvataInInviata ? "Mail inviata e contatto segnato come contattato." : "Mail inviata e contatto segnato (la copia in Inviate non si è salvata).");
      onInviata();
    } catch (e) {
      if (e.message === "sessione") return onSessione();
      setStato(e.message);
    }
  };
  return (
    <div className="stack form">
      <button className="link" onClick={() => (!toccata || confirm("Lasciare la mail senza inviarla?")) && onAnnulla()}>← Torna ai contatti</button>
      <h1 className="section-title">{rispondi ? "Rispondi a" : "Scrivi a"} {c.cantina}</h1>
      {rispondi && <p className="admin-nota">↩ Ti hanno scritto il {fmtData(c.risposta_il)}{c.risposta_oggetto ? `: «${c.risposta_oggetto}»` : ""}. La loro mail è in Posta info@.</p>}
      {modificato(lettura) && <p className="admin-nota admin-nota--chiara">✏️ Abbiamo già modificato la scheda: {lettura.esito}.</p>}
      <select className="input" aria-label="Modello" value={v.chiave} onChange={(e) => scegli(e.target.value)}>
        {scelte.map((m) => <option key={m.chiave} value={m.chiave}>{m.chiave ? `Modello: ${m.nome}` : "Mail libera (la scrivi tu)"}</option>)}
      </select>
      <small className="muted">Da: Bevotoscano &lt;info@bevotoscano.com&gt;. Le modifiche qui valgono solo per questa mail; per cambiare un modello per sempre usa «Modelli mail».</small>
      <input className="input" type="email" placeholder="A" value={v.a} onChange={set("a")} />
      <input className="input" placeholder="Oggetto" value={v.oggetto} onChange={set("oggetto")} />
      <textarea className="input" rows={16} value={v.testo} onChange={set("testo")} />
      <details className="card">
        <summary>Anteprima con la firma</summary>
        <iframe className="posta-corpo" title="Anteprima" sandbox="" srcDoc={testoInHtml(v.testo)} />
      </details>
      {stato && <p className={stato === "Invio…" ? "muted" : "error"}>{stato}</p>}
      <button className="btn btn--primary" onClick={manda} disabled={stato === "Invio…"}>{stato === "Invio…" ? "Invio…" : "Invia"}</button>
    </div>
  );
}

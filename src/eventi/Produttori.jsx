import { useEffect, useState } from "react";
import { contattiProduttori, salvaContatto, posta } from "./api.js";
import { fmtData } from "./shared.js";
import { testoInHtml, FIRMA_TESTO } from "./firma.js";

// Contatti produttori: chi invitare alla beta e chi abbiamo già sentito.
// L'invio per ora si fa da Aruba Webmail: qui si copiano indirizzo e testo e si spunta "contattato".

const VUOTO = { cantina: "", referente: "", comune: "", provincia: "", indirizzo: "", email: "", telefoni: "", instagram: "", sito: "", fonte: "", note: "", contattato_il: null };

const MODELLO = "bevotoscano-invito-beta-2";
export const INVITO = {
  oggetto: "Da Marianna di Bevotoscano: vi va di provare la nostra app?",
  testo: `{saluto},

sono Ronny di Bevotoscano. A [NOME DELL'EVENTO] avete fatto due chiacchiere con Marianna, la nostra sommelier, ed è tornata a casa con il vostro biglietto da visita. Vi scrivo per questo.

Bevotoscano è un'app gratuita che fa da punto d'incontro tra le persone e il vino toscano: raccoglie gli eventi del vino in Toscana (degustazioni, cantine aperte, fiere, visite) e dà spazio soprattutto alle piccole cantine e ai territori meno battuti, segnalando anche quando ci si arriva senza auto.

È in beta e ci piacerebbe che foste tra i primi a provarla. Le cantine le stiamo cercando e aggiungendo noi, un territorio alla volta, ma non serve aspettarci:

- aprite bevotoscano.com dal telefono (si può aggiungere alla schermata Home come un'app);
- inserite la vostra cantina da bevotoscano.com/segnala/cantina e i vostri eventi (degustazioni, visite, cantine aperte) da bevotoscano.com/segnala: li controlliamo e li pubblichiamo, senza costi;
- diteci cosa manca o cosa non vi torna, anche solo rispondendo a questa mail. In questa fase ogni parere di chi il vino lo fa vale doppio.

E se vi va, seguiteci su Instagram: @bevotoscano. Raccontiamo eventi, territori e le persone che fanno il vino, e ogni tanto passiamo in cantina con la domanda "Qual è il vino più toscano che hai?". Magari la prossima volta passiamo da voi.

A presto,
Ronny`,
};
const modello = () => { try { return { ...INVITO, ...JSON.parse(localStorage.getItem(MODELLO) || "{}") }; } catch { return INVITO; } };

// "Carlo Sarti, direttore commerciale" → "Buongiorno Carlo"; "Irene, Margherita" → "Buongiorno Irene e Margherita".
// Le parti che iniziano in minuscolo sono ruoli, non nomi.
export function saluto(referente) {
  const nomi = String(referente || "").split(",").map((p) => p.trim().split(/\s+/)[0]).filter((n) => /^\p{Lu}/u.test(n || ""));
  if (!nomi.length) return "Buongiorno";
  return `Buongiorno ${nomi.length > 1 ? `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}` : nomi[0]}`;
}

const SEGNAPOSTO = /\[[A-ZÀ-Ü' ]+\]/;
const oggi = () => new Date().toISOString().slice(0, 10);
const giorno = (iso) => (iso ? iso.slice(0, 10) : "");
const sito = (u) => (/^https?:\/\//.test(u) ? u : `https://${u}`);
const tel = (t) => t.replace(/[^\d+]/g, "");

async function copia(testo) {
  try { await navigator.clipboard.writeText(testo); return true; } catch { prompt("Copia da qui:", testo); return false; }
}

export default function Produttori({ onEsci }) {
  const [lista, setLista] = useState(null);
  const [err, setErr] = useState("");
  const [vista, setVista] = useState("da_fare");
  const [cerca, setCerca] = useState("");
  const [modifica, setModifica] = useState(null);
  const [invito, setInvitoStato] = useState(modello);
  const setInvito = (f) => setInvitoStato((v) => { const n = typeof f === "function" ? f(v) : f; localStorage.setItem(MODELLO, JSON.stringify(n)); return n; });
  const [invia, setInvia] = useState(null);
  const [copiato, setCopiato] = useState("");
  const guasto = (e) => (e.message === "sessione" ? onEsci() : setErr(e.message));

  useEffect(() => { contattiProduttori().then(setLista).catch((e) => { setLista([]); guasto(e); }); }, []);

  const salva = async (c) => {
    setErr("");
    try {
      const r = await salvaContatto(c);
      setLista((l) => (c.id ? l.map((x) => (x.id === c.id ? r : x)) : [...l, r]));
      return true;
    } catch (e) { guasto(e); return false; }
  };
  const segna = (c, data) => salva({ id: c.id, contattato_il: data ? new Date(`${data}T12:00:00`).toISOString() : null });
  const fatto = (chiave) => { setCopiato(chiave); setTimeout(() => setCopiato((k) => (k === chiave ? "" : k)), 2000); };
  const testoPer = (c) => invito.testo.replaceAll("{saluto}", saluto(c.referente));
  const copiaInvito = async (c) => {
    const testo = testoPer(c);
    if (SEGNAPOSTO.test(testo) && !confirm("Nel testo c'è ancora un segnaposto tra parentesi quadre (es. [NOME DELL'EVENTO]). Copiarlo lo stesso?")) return;
    if (await copia(testo)) fatto(`t${c.id}`);
  };

  if (invia) {
    return <InviaInvito c={invia} oggetto={invito.oggetto} testo={testoPer(invia)} onAnnulla={() => setInvia(null)} onSessione={onEsci}
      onInviata={async () => { await segna(invia, oggi()); setInvia(null); }} />;
  }
  if (modifica) {
    return <Scheda iniziale={modifica} onAnnulla={() => setModifica(null)} onSalva={async (c) => (await salva(c)) && setModifica(null)} err={err} />;
  }

  const tutte = lista || [];
  const q = cerca.trim().toLowerCase();
  const conta = (v) => tutte.filter((c) => (v === "tutti" ? true : v === "fatti" ? c.contattato_il : !c.contattato_il)).length;
  const visibili = tutte
    .filter((c) => (vista === "tutti" ? true : vista === "fatti" ? c.contattato_il : !c.contattato_il))
    .filter((c) => !q || `${c.cantina} ${c.referente || ""} ${c.comune || ""} ${c.email || ""}`.toLowerCase().includes(q));

  return (
    <>
      <h1 className="page-title">Contatti produttori</h1>
      <p className="muted">Le cantine da invitare alla beta. <b>Invia invito</b> manda la mail da info@bevotoscano.com con la firma, ne salva una copia in Inviate e spunta <b>Contattato</b> con la data. Se la mandi da Aruba Webmail, usa <b>Copia testo</b> e spunta a mano.</p>
      <div className="chips">
        {[["da_fare", "Da contattare"], ["fatti", "Contattati"], ["tutti", "Tutti"]].map(([k, l]) => (
          <button key={k} className={`chip ${vista === k ? "chip--on" : ""}`} onClick={() => setVista(k)}>{l} ({conta(k)})</button>
        ))}
        <button className="chip" onClick={() => setModifica({ ...VUOTO })}>+ Aggiungi produttore</button>
      </div>
      <details className="card">
        <summary><b>Testo dell'invito</b> <small className="muted">(si salva su questo dispositivo; {"{saluto}"} diventa "Buongiorno Carlo")</small></summary>
        <div className="stack form" style={{ marginTop: 10 }}>
          <div className="row">
            <input className="input" style={{ flex: 1 }} value={invito.oggetto} onChange={(e) => setInvito((v) => ({ ...v, oggetto: e.target.value }))} />
            <button className="link" onClick={async () => (await copia(invito.oggetto)) && fatto("oggetto")}>{copiato === "oggetto" ? "Copiato ✓" : "Copia oggetto"}</button>
          </div>
          <textarea className="input" rows={14} value={invito.testo} onChange={(e) => setInvito((v) => ({ ...v, testo: e.target.value }))} />
          <button className="link" onClick={() => confirm("Tornare al testo originale?") && setInvito(INVITO)}>Ripristina il testo originale</button>
        </div>
      </details>
      <input className="input" placeholder="Cerca cantina, persona, comune" value={cerca} onChange={(e) => setCerca(e.target.value)} />
      {err && <p className="error">{err}</p>}
      {!lista && <p className="muted">Carico…</p>}
      {lista && visibili.length === 0 && <p className="muted">{vista === "da_fare" ? "Nessuno da contattare: tutti sentiti." : "Niente qui."}</p>}
      <div className="list">
        {visibili.map((c) => (
          <article key={c.id} className="card stack">
            <div className="admin-testa">
              <span className={`admin-origine ${c.contattato_il ? "admin-verifica--ok" : ""}`}>{c.contattato_il ? `Contattato il ${fmtData(c.contattato_il, false)}` : "Da contattare"}</span>
              <small className="evento-data">{[c.comune, c.provincia && `(${c.provincia})`].filter(Boolean).join(" ")}</small>
            </div>
            <strong className="evento-titolo">{c.cantina}</strong>
            <dl className="admin-qualifica">
              {c.referente && <><dt>Referente</dt><dd>{c.referente}</dd></>}
              {c.email && <><dt>Email</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a> <button className="link" onClick={async () => (await copia(c.email)) && fatto(`e${c.id}`)}>{copiato === `e${c.id}` ? "copiata ✓" : "copia"}</button></dd></>}
              {c.telefoni && <><dt>Telefono</dt><dd>{c.telefoni.split(",").map((t, i) => <span key={i}>{i > 0 && ", "}<a className="link" href={`tel:${tel(t)}`}>{t.trim()}</a></span>)}</dd></>}
              {c.instagram && <><dt>Instagram</dt><dd><a className="link" href={`https://www.instagram.com/${c.instagram.replace(/^@/, "")}/`} target="_blank" rel="noopener">@{c.instagram.replace(/^@/, "")} ↗</a></dd></>}
              {c.sito && <><dt>Sito</dt><dd><a className="link" href={sito(c.sito)} target="_blank" rel="noopener">{c.sito} ↗</a></dd></>}
              {c.indirizzo && <><dt>Indirizzo</dt><dd>{c.indirizzo}</dd></>}
              {c.fonte && <><dt>Conosciuti</dt><dd>{c.fonte}</dd></>}
            </dl>
            {c.note && <p className="admin-nota admin-nota--chiara">{c.note}</p>}
            <div className="row">
              <label className="admin-check">
                <input type="checkbox" checked={!!c.contattato_il} onChange={(e) => (e.target.checked ? segna(c, oggi()) : confirm("Togliere la spunta di contattato?") && segna(c, null))} />
                Contattato
              </label>
              {c.contattato_il && <input className="input" type="date" style={{ maxWidth: 170 }} value={giorno(c.contattato_il)} max={oggi()} onChange={(e) => e.target.value && segna(c, e.target.value)} />}
              {c.email && <button className="btn btn--primary" onClick={() => setInvia(c)}>{c.contattato_il ? "Scrivi di nuovo" : "Invia invito"}</button>}
              {c.email && <button className="link" onClick={() => copiaInvito(c)}>{copiato === `t${c.id}` ? "Testo copiato ✓" : "Copia testo"}</button>}
              <button className="link" onClick={() => setModifica(c)}>Modifica</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Scheda({ iniziale, onAnnulla, onSalva, err }) {
  const [v, setV] = useState(iniziale);
  const [invio, setInvio] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const campi = [
    ["cantina", "Cantina *"], ["referente", "Referente (es. Carlo Sarti, direttore commerciale)"], ["email", "Email"],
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
      <h1 className="section-title">{v.id ? v.cantina : "Nuovo produttore"}</h1>
      {campi.map(([k, l]) => <input key={k} className="input" placeholder={l} aria-label={l} value={v[k] || ""} onChange={set(k)} required={k === "cantina"} />)}
      <textarea className="input" rows={4} placeholder="Note (cosa vi siete detti, quando richiamare…)" value={v.note || ""} onChange={set("note")} />
      {err && <p className="error">{err}</p>}
      <button className="btn btn--primary" type="submit" disabled={invio}>{invio ? "Salvo…" : "Salva"}</button>
    </form>
  );
}

// La mail parte dalla funzione "posta" (SMTP di Aruba, info@): testo semplice + versione HTML con la firma.
function InviaInvito({ c, oggetto, testo, onAnnulla, onInviata, onSessione }) {
  const [v, setV] = useState({ a: c.email || "", oggetto, testo });
  const [stato, setStato] = useState("");
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const manda = async () => {
    if (!v.a.trim()) return setStato("Manca il destinatario.");
    if (SEGNAPOSTO.test(v.testo + v.oggetto)) return setStato("C'è ancora un segnaposto tra parentesi quadre (es. [NOME DELL'EVENTO]): completalo prima di inviare.");
    if (!confirm(`Inviare l'invito a ${v.a.trim()}?`)) return;
    setStato("Invio…");
    try {
      const r = await posta("invia", { a: v.a.trim(), oggetto: v.oggetto, testo: `${v.testo.trim()}\n\n${FIRMA_TESTO}`, html: testoInHtml(v.testo) });
      alert(r.salvataInInviata ? "Invito inviato e segnato come contattato." : "Invito inviato e segnato come contattato (la copia in Inviate non si è salvata).");
      onInviata();
    } catch (e) {
      if (e.message === "sessione") return onSessione();
      setStato(e.message);
    }
  };
  return (
    <div className="stack form">
      <button className="link" onClick={() => (v.testo === testo || confirm("Lasciare l'invito senza inviarlo?")) && onAnnulla()}>← Torna ai contatti</button>
      <h1 className="section-title">Invito a {c.cantina}</h1>
      <small className="muted">Da: Bevotoscano &lt;info@bevotoscano.com&gt;. Le modifiche qui valgono solo per questa mail.</small>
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

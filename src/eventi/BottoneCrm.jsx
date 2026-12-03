import { useEffect, useState } from "react";
import { contattiCrm, mettiNelCrm, trova, daAttore, daEvento } from "./crm.js";

// "＋ CRM" sulle schede di cantine, enoteche ed eventi: la porta nel CRM (una volta sola).
export default function BottoneCrm({ attore, evento }) {
  const c = attore ? daAttore(attore) : daEvento(evento);
  const [dentro, setDentro] = useState(null);
  const [lavoro, setLavoro] = useState(false);
  useEffect(() => { contattiCrm().then((l) => setDentro(!!trova(l, c))).catch(() => setDentro(false)); }, [attore?.id, evento?.id]);
  if (dentro === null) return null;
  if (dentro) return <small className="admin-origine admin-verifica--ok">✓ Nel CRM</small>;
  return (
    <button className="link" disabled={lavoro} onClick={async () => {
      setLavoro(true);
      try { await mettiNelCrm(c); setDentro(true); } catch (e) { alert(e.message === "sessione" ? "Sessione scaduta: rientra nell'admin." : e.message); }
      setLavoro(false);
    }}>{lavoro ? "Aggiungo…" : "＋ CRM"}</button>
  );
}

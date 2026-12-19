import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { pos } from "./luoghi.js";
import { PROVINCE_BOX } from "../zone.js";
import { mappaFerma, sistemaNomi, disegnaZone, inquadra, inquadraPunti } from "../mappaFerma.js";

// La mappa delle cantine: parte già vicina alle cantine, con un tocco si accende e si sposta con un dito (mappaFerma.js)
// e fa da filtro per zona.
// Senza onZona (la pagina di una cantina) mostra solo il pallino, da vicino.
export default function MappaCantine({ cantine, attiva, onScegli, zona, onZona, provincia, conta, enoteche }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const zone = useRef(null);
  const inquadrata = useRef("");
  useEffect(() => {
    map.current = mappaFerma(box.current);
    map.current.on("moveend zoomend", () => sistemaNomi(box.current, map.current));
    zone.current = L.layerGroup().addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    inquadra(map.current, null);
    return () => map.current.remove();
  }, []);
  useEffect(() => {
    if (!onZona) return;
    disegnaZone(zone.current, { conta, zona, onZona });
    sistemaNomi(box.current, map.current);
  }, [zona, conta, provincia]);
  useEffect(() => {
    layer.current.clearLayers();
    const punti = [];
    cantine.forEach((c, i) => {
      const p = pos(c);
      if (!p) return;
      // piccolo scostamento per le cantine dello stesso comune, così non si sovrappongono
      const q = [p[0] + (i % 3) * 0.004, p[1] + (i % 2) * 0.006];
      const on = c.id === attiva;
      // le enoteche hanno il pallino oro bordato di viola, le cantine viola (vino se intervistate)
      const stile = c.enoteca
        ? { radius: on ? 11 : 8, color: "#432543", weight: 2.5, fillColor: "#F2B33D", fillOpacity: 1 }
        : { radius: on ? 11 : 8, color: "#FFFDF8", weight: 2, fillColor: on ? "#B3243B" : c.intervistata ? "#B3243B" : "#432543", fillOpacity: 1 };
      L.circleMarker(q, { ...stile, bubblingMouseEvents: false, pane: "pallini" })
        .on("click", () => onScegli(c.id)).addTo(layer.current);
      punti.push(q);
    });
    if (!onZona) { if (punti.length) map.current.fitBounds(punti, { padding: [36, 36], maxZoom: 11 }); return; }
    // la zona scelta; se no la provincia, inquadrata tutta; se no da vicino le cantine mostrate.
    // Solo quando cambia cosa si mostra: toccare un pallino non sposta la mappa che hai avvicinato tu.
    const chiave = `${zona}|${provincia}|${cantine.map((c) => c.id).join(",")}`;
    if (chiave !== inquadrata.current) {
      inquadrata.current = chiave;
      if (zona || provincia) inquadra(map.current, zona, PROVINCE_BOX[provincia]);
      else inquadraPunti(map.current, punti);
      sistemaNomi(box.current, map.current);
    }
  }, [cantine, attiva, enoteche, zona, provincia]);
  return <div ref={box} className={`mappa mappa--ferma ${onZona ? "mappa--bassa" : "mappa--piccola"}`} />;
}

import { Suspense, lazy } from "react";

// La mappa degli eventi (con leaflet, la parte più pesante dell'app) si scarica solo quando serve:
// chi guarda la lista non la paga. Intanto c'è un riquadro vuoto della stessa misura.
const MappaVera = lazy(() => import("./Mappa.jsx"));
export default function Mappa(props) {
  return <Suspense fallback={<div className="mappa mappa--ferma" />}><MappaVera {...props} /></Suspense>;
}

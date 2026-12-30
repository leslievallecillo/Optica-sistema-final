import { useState } from "react";
import { api } from "../lib/api.js";
import { useTitle } from "../lib/hooks.js";
import { fmtDate, money } from "../lib/format.js";
import { maskTelefono } from "../lib/validar.js";
import { nube } from "../lib/nube.js";
import { useNegocio } from "../lib/store.js";
import { waLink } from "../components/Icons.jsx";
import Ola from "../components/Ola.jsx";

const PASOS = [
  { nombre: "Recibido", detalle: "Tu orden quedó registrada.", icono: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { nombre: "En laboratorio", detalle: "Estamos preparando tus lentes.", icono: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9" },
  { nombre: "Listo para retirar", detalle: "Ya puedes pasar por ellos.", icono: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2M9 14l2 2 4-4" },
  { nombre: "Entregado", detalle: "Que los disfrutes.", icono: "M7 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 12a1.5 1.5 0 0 1 2 0" },
];
const PASO = { taller: 0, solicitado: 1, en_proceso: 1, terminado: 2, entregado: 3 };

const Icono = ({ d }) => <span className="mp__ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg></span>;

export default function Seguimiento() {
  useTitle("Mi pedido");
  const n = useNegocio();
  const [numero, setNumero] = useState(""); const [telefono, setTelefono] = useState("");
  const [d, setD] = useState(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function buscar(e) {
    e.preventDefault(); setBusy(true); setMsg(""); setD(null);
    try { setD((await api("/seguimiento", { method: "POST", body: { numero, telefono } })).data); } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  const ayuda = n?.whatsapp ? waLink(n.whatsapp, d ? `Hola, quiero saber de mi pedido ${d.numero}.` : "Hola, quiero saber de mi pedido.") : "";
  return (
    <>
      <section className="mp__hero">
        <div className="container">
          <div>
            <h1>¿Cómo van tus lentes?</h1>
            <p>Escribe el número de tu recibo y el teléfono que dejaste. Te mostramos en qué paso están.</p>
          </div>
          <img src={nube("/img/lentes/ambar.webp")} alt="" />
        </div>
        <Ola />
      </section>

      <div className="container mp">
        <div className="mp__card">
          <form className="mp__form" onSubmit={buscar}>
            <label className="field"><span className="field__label">Número de recibo</span><input value={numero} onChange={(e) => setNumero(e.target.value.toUpperCase().slice(0, 20))} placeholder="VTA-000001" required /></label>
            <label className="field"><span className="field__label">Teléfono</span><input type="tel" inputMode="numeric" value={telefono} onChange={(e) => setTelefono(maskTelefono(e.target.value))} placeholder="0000-0000" required /></label>
            <button type="submit" className="btn" disabled={busy}>{busy ? "Buscando…" : "Consultar"}</button>
          </form>
          {msg && <p role="alert" className="mp__error">{msg}</p>}
        </div>

        {d ? (
          <div className="mp__card mp__res" role="status">
            <header>
              <div><h2>{d.numero}</h2><p>Compra del {fmtDate(d.fecha)}</p></div>
              {!d.anulado && <span className={`mp__saldo${d.saldo > 0 ? " mp__saldo--debe" : ""}`}>{d.saldo > 0 ? `Saldo pendiente: ${money(d.saldo)}` : "Todo pagado"}</span>}
            </header>
            {d.anulado ? <p className="mp__error">Esta compra fue anulada. Comunícate con la óptica.</p> : <>
              {d.lentes.length === 0 && <p>Esta compra no tiene lentes por fabricar.</p>}
              {d.lentes.map((l, k) => (
                <div key={k}>
                  {l.estado === "cancelado" ? <p className="mp__error">Orden cancelada.</p> : (
                    <ol className="mp__pasos">{PASOS.map((p, i) => (
                      <li key={p.nombre} data-hecho={i <= PASO[l.estado]} aria-current={i === PASO[l.estado] ? "step" : undefined}><Icono d={p.icono} />{p.nombre}</li>))}</ol>)}
                  {l.fechaEntrega ? <p className="mp__fecha">Entregado el {fmtDate(l.fechaEntrega)}.</p> : l.fechaEstimada && <p className="mp__fecha">Entrega prometida: {fmtDate(l.fechaEstimada)}.</p>}
                </div>))}
            </>}
          </div>
        ) : (
          <ol className="mp__guia">{PASOS.map((p) => <li key={p.nombre}><Icono d={p.icono} /><strong>{p.nombre}</strong><small>{p.detalle}</small></li>)}</ol>
        )}
        {ayuda && <p style={{ textAlign: "center", margin: 0 }}>¿No encuentras tu recibo? <a href={ayuda} target="_blank" rel="noreferrer">Escríbenos por WhatsApp</a></p>}
      </div>
    </>
  );
}

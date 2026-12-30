import { useState } from "react";
import { Link } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, todayISO } from "../../lib/format.js";
import { ErrorBox, Skeleton } from "../ui.jsx";
import { useAuth } from "../Auth.jsx";
import { enlaceWhatsApp } from "../../lib/whatsapp.js";
import BotonCorreo from "../BotonCorreo.jsx";
import { msgCita, msgCobro, msgRenovacion, msgSeguimiento, sinNegrita } from "../mensajes.js";
import { useNegocio } from "../../lib/store.js";

const fechaLarga = () => { const t = new Date().toLocaleDateString("es-NI", { weekday: "long", day: "numeric", month: "long" }); return t[0].toUpperCase() + t.slice(1); };
import { Anillo, Area } from "../Graficas.jsx";
import Icon from "../Icon.jsx";

const Wa = ({ tel, texto, etiqueta = "WhatsApp" }) => { const u = enlaceWhatsApp(tel, texto); return u ? <a className="tb__btn" href={u} target="_blank" rel="noopener noreferrer">{etiqueta}</a> : null; };

// Una fila de cualquier lista: a la izquierda quién, a la derecha el dato y lo que se puede hacer.
const Fila = ({ titulo, detalle, dato, nota, mal, accion }) => (
  <li>
    <div className="tb__quien"><strong>{titulo}</strong><small>{detalle}</small></div>
    <div className="tb__dato"><span>{dato}</span>{nota && <small className={mal ? "es-mal" : ""}>{nota}</small>}</div>
    <div className="tb__acc">{accion}</div>
  </li>
);

const ESTADOS = { solicitado: "Solicitado", en_proceso: "En proceso", taller: "En taller", terminado: "Terminado" };

export default function Inicio() {
  const negocio = useNegocio()?.business_name;
  useTitle("Inicio");
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi("/admin/inicio");
  const [pestana, setPestana] = useState("");
  const [lado, setLado] = useState("citas");
  // El trabajo del día en una sola tarjeta con pestañas; cada rol solo ve las suyas.
  const trabajo = data ? [
    ["trabajos", "Por entregar", "/admin/entregas", "No hay lentes en proceso.", (o) => {
      const tarde = o.fechaEstimada && o.estado !== "terminado" && o.fechaEstimada.slice(0, 10) < todayISO();
      return <Fila key={o.id} titulo={o.cliente} detalle={o.saldo > 0 ? `Debe ${money(o.saldo)}` : "Pagado"} dato={o.fechaEstimada ? fmtDate(o.fechaEstimada) : "Sin fecha"}
        nota={tarde ? "Atrasado" : ESTADOS[o.estado]} mal={tarde} accion={<Link className="tb__btn" to={`/admin/ventas/${o.ventaId}`}>Abrir</Link>} />;
    }],
    ["cobros", "Por cobrar", "/admin/ventas?estado=abierta", "Nadie tiene saldo pendiente.", (v) =>
      <Fila key={v.id} titulo={<Link to={`/admin/ventas/${v.id}`}>{v.cliente}</Link>} detalle={v.numero} dato={money(v.saldo)} nota={fmtDate(v.fecha)}
        accion={<Wa tel={v.telefono} texto={msgCobro(v, negocio)} etiqueta="Recordar" />} />],
    ["cotizaciones", "Cotizaciones", "/admin/cotizaciones", "No hay cotizaciones vigentes.", (q) =>
      <Fila key={q.id} titulo={<Link to={`/admin/cotizaciones/${q.id}`}>{q.cliente}</Link>} detalle={q.numero} dato={money(q.total)} nota={`Vence ${fmtDate(q.validaHasta)}`}
        accion={<Wa tel={q.telefono} texto={msgSeguimiento(q, negocio)} etiqueta="Seguimiento" />} />],
    ["reclamos", "Reclamos", "/admin/reclamos", "No hay reclamos pendientes.", (r) =>
      <Fila key={r.id} titulo={r.cliente} detalle={r.motivo} dato={fmtDate(r.fecha)} accion={<Link className="tb__btn" to="/admin/reclamos">Atender</Link>} />],
  ].filter(([k]) => data[k]) : [];
  const activa = trabajo.find(([k]) => k === pestana) ?? trabajo[0];

  const meses = data?.ventasMes;
  // De todo lo vendido en el año, cuánto ya entró y cuánto falta por cobrar.
  const vendido = meses?.reduce((s, m) => s + m.monto, 0) ?? 0;
  const porCobrar = data?.porCobrar ?? 0;
  const cartera = [{ etiqueta: "Cobrado", monto: Math.max(0, vendido - porCobrar) }, { etiqueta: "Por cobrar", monto: porCobrar }];

  const sinCuadrar = data?.avisos?.find((a) => a.clave === "caja")?.cantidad;
  const varios = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;
  // Cada tarjeta: destino, título, icono, cifra, detalle y texto del enlace. Solo las que el rol puede abrir.
  const tarjetas = [
    data?.caja && ["/admin/caja", "Cobrado hoy", "cash", money(data.caja.total), sinCuadrar ? `${varios(sinCuadrar, "día", "días")} sin cuadrar` : `${money(data.caja.efectivo)} en efectivo`, "Cuadrar caja"],
    data?.expedientes && ["/admin/expedientes?estado=abierto", "Exámenes sin vender", "eye", data.expedientes.n, "Con su medida tomada, sin venta", "Ver expedientes"],
    data?.stock && ["/admin/inventario", "Productos por reponer", "box", data.stock.bajos, varios(data.stock.agotados, "agotado", "agotados"), "Ver inventario"],
    data?.compras && ["/admin/compras", "Compras del mes", "truck", money(data.compras.total), varios(data.compras.n, "compra registrada", "compras registradas"), "Ver compras"],
  ].filter(Boolean);

  return (
    <>
      <header className="inicio-head tb-saludo">
        <div><h1>Hola, {user.nombres}</h1><p>{fechaLarga()}</p></div>
      </header>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && <Skeleton />}
      {data && <>
        <div className="dk">
          {tarjetas.map(([to, titulo, icono, valor, nota, ir]) => (
            <Link key={to} to={to} className="kp kp--ir">
              <span className="kp__cab"><h2>{titulo}</h2><span aria-hidden="true"><Icon name={icono} size={18} /></span></span>
              <strong className="kp__valor">{valor}</strong>
              <span className="kp__nota">{nota}</span>
              <span className="kp__ir">{ir}<Icon name="arrow" size={15} /></span>
            </Link>))}
        </div>
        {meses && (
          <div className="dk-fila">
            <Area titulo="Ventas por mes" sub="Últimos 12 meses" filas={meses} extra={<p className="ar__total">{money(meses.reduce((s, m) => s + m.monto, 0))}</p>} />
            <Anillo titulo="Cartera" sub="De lo vendido en los últimos 12 meses" filas={cartera} />
          </div>)}
        <div className="dk-fila">
          {activa && (
            <section className="tb" aria-label="Trabajo en curso">
              <header className="tb__head">
                <div className="tb__tabs" role="tablist">{trabajo.map(([k, t]) => (
                  <button key={k} type="button" role="tab" aria-selected={activa[0] === k} onClick={() => setPestana(k)}>{t}<span>{data[k].length}</span></button>))}</div>
                <Link to={activa[2]}>Ver todo</Link>
              </header>
              {data[activa[0]].length === 0 ? <p className="tb__vacio">{activa[3]}</p> : <ul className="tb__lista">{data[activa[0]].slice(0, 6).map(activa[4])}</ul>}
            </section>
          )}
          <section className="tb tb--corta" aria-label="Citas y renovaciones">
            <header className="tb__head">
              <div className="tb__tabs" role="tablist">{[["citas", "Citas", data.proximasCitas], ["renov", "Renovaciones", data.renovaciones]].map(([k, t, l]) => (
                <button key={k} type="button" role="tab" aria-selected={lado === k} onClick={() => setLado(k)}>{t}<span>{l.length}</span></button>))}</div>
              {lado === "citas" && <Link to="/admin/citas">Agenda</Link>}
            </header>
            {lado === "citas" ? (data.proximasCitas.length === 0 ? <p className="tb__vacio">No hay citas próximas.</p> : (
              <ul className="tb__lista">{data.proximasCitas.slice(0, 6).map((c) => (
                <Fila key={c.id} titulo={c.cliente} detalle={[fmtDate(c.fecha), c.hora].filter(Boolean).join(", ")} accion={<Wa tel={c.telefono} texto={msgCita(c, negocio)} />} />))}</ul>))
              : (data.renovaciones.length === 0 ? <p className="tb__vacio">Ninguna renovación próxima.</p> : (
              <ul className="tb__lista">{data.renovaciones.slice(0, 6).map((r) => {
                const texto = msgRenovacion(r, negocio);
                return <Fila key={r.id} titulo={<Link to={`/admin/expedientes/${r.id}`}>{r.cliente}</Link>} detalle={`${r.vencida ? "Venció" : "Vence"} el ${fmtDate(r.renovarEn)}`}
                  accion={enlaceWhatsApp(r.telefono, texto) ? <Wa tel={r.telefono} texto={texto} />
                    : <BotonCorreo de="renovacion" id={r.id} cliente={r.cliente} asunto="Su examen de la vista, Óptica 2020" mensaje={sinNegrita(texto)}>Correo</BotonCorreo>} />;
              })}</ul>))}
          </section>
        </div>
      </>}
    </>
  );
}

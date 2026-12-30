// Tarjetas y gráficas del Inicio y de Estadísticas: mismas piezas para que las dos se vean igual.
import Icon from "./Icon.jsx";
import { Delta } from "./ui.jsx";
import { money } from "../lib/format.js";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const mesCorto = (m) => MESES[Number(m.slice(5, 7)) - 1];
export const mesLargo = (m) => `${mesCorto(m)} ${m.slice(0, 4)}`;
const corto = (v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : Math.round(v));

// Curva suave sobre un lienzo de 100 × 100 (se estira al tamaño de la tarjeta).
function curva(valores, techo, margen = 0) {
  const v = valores.length > 1 ? valores : [valores[0] ?? 0, valores[0] ?? 0];
  const p = v.map((y, i) => [(i / (v.length - 1)) * 100, 100 - margen - (y / (techo || 1)) * (100 - margen * 2)]);
  const linea = p.slice(1).reduce((d, [x, y], i) => {
    const [ax, ay] = p[i], medio = (ax + x) / 2;
    return `${d} C ${medio} ${ay}, ${medio} ${y}, ${x} ${y}`;
  }, `M ${p[0][0]} ${p[0][1]}`);
  return { linea, area: `${linea} L 100 100 L 0 100 Z`, puntos: p };
}

const Trazo = ({ linea, area, id }) => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.22" /><stop offset="1" stopColor="currentColor" stopOpacity="0.02" /></linearGradient></defs>
    <path d={area} fill={`url(#${id})`} />
    <path d={linea} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
  </svg>
);

// Cifra con su icono, su comparación y la tendencia dibujada abajo.
export function Kpi({ id, titulo, valor, icono, serie, delta, nota }) {
  const { linea, area } = curva(serie, Math.max(1, ...serie), 8);
  return (
    <article className="kp">
      <div className="kp__cab"><h2>{titulo}</h2><span aria-hidden="true"><Icon name={icono} size={18} /></span></div>
      <p className="kp__valor">{valor}</p>
      <div className="kp__nota">{delta ? <Delta {...delta} /> : <span>{nota}</span>}</div>
      <div className="kp__linea"><Trazo linea={linea} area={area} id={`kp-${id}`} /></div>
    </article>
  );
}

// Gráfica principal: ventas por mes como área, con escala y el detalle de cada mes al pasar el cursor.
export function Area({ titulo, sub, filas, extra }) {
  const max = Math.max(1, ...filas.map((f) => f.monto));
  const base = 10 ** Math.floor(Math.log10(max));
  const techo = Math.ceil(max / (base / 2)) * (base / 2);
  const { linea, area, puntos } = curva(filas.map((f) => f.monto), techo);
  return (
    <section className="tb ar">
      <header className="tb__head"><div><h2>{titulo}</h2><p>{sub}</p></div>{extra}</header>
      {filas.length === 0 ? <p className="tb__vacio">Sin datos en estas fechas.</p> : (
        <div className="ar__cuerpo">
          <div className="ar__eje" aria-hidden="true">{[1, 0.75, 0.5, 0.25, 0].map((p) => <span key={p}>{corto(techo * p)}</span>)}</div>
          <div className="ar__lienzo">
            {[0, 25, 50, 75, 100].map((y) => <hr key={y} style={{ top: `${y}%` }} />)}
            <Trazo linea={linea} area={area} id="ar-relleno" />
            {filas.map((f, i) => (
              <span key={f.etiqueta} className="ar__punto" style={{ left: `${filas.length > 1 ? puntos[i][0] : 50}%`, top: `${puntos[i][1]}%` }} title={`${mesLargo(f.etiqueta)}: ${money(f.monto)} en ${f.n} ventas`}>
                <span className="visually-hidden">{mesLargo(f.etiqueta)}: {money(f.monto)}</span>
              </span>))}
          </div>
          <div className="ar__meses" aria-hidden="true">{filas.map((f) => <span key={f.etiqueta}>{mesCorto(f.etiqueta)}</span>)}</div>
        </div>)}
    </section>
  );
}

const TONOS = [100, 72, 50, 32, 18];
const tono = (i) => `color-mix(in srgb, var(--a-link) ${TONOS[i]}%, var(--a-surface))`;

// Anillo con su leyenda; cada parte lleva nombre y porcentaje, no depende solo del color.
export function Anillo({ titulo, sub, filas, nombre = (x) => x }) {
  const total = filas.reduce((s, f) => s + f.monto, 0);
  const partes = filas.length > 5 ? [...filas.slice(0, 4), { etiqueta: "Otros", monto: filas.slice(4).reduce((s, f) => s + f.monto, 0) }] : filas;
  let inicio = 0;
  return (
    <section className="tb an">
      <header className="tb__head"><div><h2>{titulo}</h2><p>{sub}</p></div></header>
      {!total ? <p className="tb__vacio">Sin datos en estas fechas.</p> : (
        <div className="an__cuerpo">
          <div className="an__aro">
            <svg viewBox="0 0 42 42" aria-hidden="true">{partes.map((f, i) => {
              const largo = (f.monto / total) * 100, desde = inicio; inicio += largo;
              return <circle key={f.etiqueta} cx="21" cy="21" r="15.9155" fill="none" stroke={tono(i)} strokeWidth="6" strokeDasharray={`${largo} ${100 - largo}`} strokeDashoffset={25 - desde} />;
            })}</svg>
            <p><strong>{corto(total)}</strong><span>C$ en total</span></p>
          </div>
          <ul>{partes.map((f, i) => (
            <li key={f.etiqueta}><i style={{ background: tono(i) }} aria-hidden="true" /><span>{nombre(f.etiqueta)}</span><b>{Math.round((f.monto / total) * 100)} %</b><small>{money(f.monto)}</small></li>))}</ul>
        </div>)}
    </section>
  );
}

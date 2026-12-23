import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

// Cada estilo tiene su color; los cuatro comparten luz y saturación para que convivan (OKLCH).
const SLIDES = [
  { id: "carey", nombre: "Carey", titulo: "Calidez que combina con todo", texto: "Acetato con vetas de carey, redondo y liviano para el día a día.", fondo: "oklch(0.5 0.06 155)",
    modelo: { forma: "redonda", a: 1.08, b: 0.98, grosor: 0.17, puente: 0.42, material: "carey", color: "#7a3d10", lente: "#e6efe9", opacidad: 0.14 } },
  { id: "gato", nombre: "Cat eye", titulo: "Una mirada con carácter", texto: "Puntas que suben hacia la sien y levantan el rostro.", fondo: "oklch(0.535 0.12 38)",
    modelo: { forma: "gato", a: 1.14, b: 0.82, grosor: 0.18, puente: 0.38, material: "acetato", color: "#4d0a1d", lente: "#ffe3da", opacidad: 0.16 } },
  { id: "aviador", nombre: "Aviador", titulo: "Ligero, clásico y dorado", texto: "Metal delgado con doble puente. Casi no se siente puesto.", fondo: "oklch(0.48 0.075 250)",
    modelo: { forma: "aviador", a: 1.13, b: 0.92, grosor: 0.055, puente: 0.4, material: "metal", color: "#e7b95a", lente: "#9fb4d4", opacidad: 0.32 } },
  { id: "recta", nombre: "Rectangular", titulo: "El negro que nunca falla", texto: "Líneas rectas y firmes que van con cualquier ocasión.", fondo: "oklch(0.54 0.085 62)",
    modelo: { forma: "recta", a: 1.14, b: 0.74, grosor: 0.19, puente: 0.38, material: "acetato", color: "#0c0c0e", lente: "#fff1dc", opacidad: 0.14 } },
];

const OLA = "M0 64C120 64 120 26 240 26S360 64 480 64 600 26 720 26 840 64 960 64 1080 26 1200 26 1320 64 1440 64 1560 26 1680 26 1800 64 1920 64 2040 26 2160 26 2280 64 2400 64 2520 26 2640 26 2760 64 2880 64V140H0Z";

function Flecha({ izq }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{izq ? <path d="M19 12H5M11 18l-6-6 6-6" /> : <path d="M5 12h14M13 6l6 6-6 6" />}</svg>;
}

// Portada: las monturas hacen fila como en una vitrina. La del frente cae detrás de la ola,
// la siguiente avanza creciendo y el fondo toma el color del nuevo estilo.
export default function Hero3D() {
  const n = SLIDES.length;
  const [i, setI] = useState(0);
  const [pausado, setPausado] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [quieto, setQuieto] = useState(false);
  const [listo, setListo] = useState(false);
  const lienzo = useRef(null);
  const escena = useRef(null);
  const paso = useRef({ i: 0, dir: 1 });
  const toque = useRef(null);
  const ir = (k, dir) => {
    const destino = ((k % n) + n) % n;
    paso.current = { i: destino, dir: dir ?? (destino > i ? 1 : -1) };
    setI(destino);
  };

  useEffect(() => {
    let vivo = true;
    // El motor 3D se carga aparte para no frenar el resto de la página.
    import("../lib/lentes3d.js").then(({ crearEscena }) => {
      if (!vivo || !lienzo.current) return;
      const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      escena.current = crearEscena(lienzo.current, SLIDES.map((s) => s.modelo), { quieto: reducido });
      escena.current.ir(paso.current.i, paso.current.dir);
      setListo(true);
    }).catch(() => setListo(false));
    return () => { vivo = false; escena.current?.destruir(); escena.current = null; };
  }, []);
  useEffect(() => { escena.current?.ir(i, paso.current.dir); }, [i]);

  const s = SLIDES[i];
  const palabras = s.titulo.split(" ");
  return (
    <section className="ic" style={{ "--fondo": s.fondo, "--antes": SLIDES[(i - paso.current.dir + n) % n].fondo }} aria-roledescription="carrusel" aria-label="Estilos de monturas" data-listo={listo}
      data-paused={pausado || quieto} onKeyDown={(e) => { if (e.key === "ArrowRight") ir(i + 1, 1); if (e.key === "ArrowLeft") ir(i - 1, -1); }}>
      {SLIDES.map((x, k) => <span key={x.id} className="ic__fondo" data-on={k === i} style={{ background: x.fondo }} aria-hidden="true" />)}
      <div className="ic__luz" aria-hidden="true" />
      <canvas ref={lienzo} className="ic__lienzo" role="img" aria-label={`Ilustración 3D de una montura estilo ${s.nombre}. Arrástrala para girarla.`}
        onPointerDown={(e) => { setQuieto(true); toque.current = { x: e.clientX, y: e.clientY, tipo: e.pointerType }; }}
        onPointerUp={(e) => {
          setQuieto(false);
          const t = toque.current; toque.current = null;
          if (t && t.tipo !== "mouse") { const dx = e.clientX - t.x; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - t.y)) ir(i - Math.sign(dx), -Math.sign(dx)); }
        }}
        onPointerCancel={() => { setQuieto(false); toque.current = null; }} />

      <svg className="ic__ola ic__ola--atras" viewBox="0 0 2880 140" preserveAspectRatio="none" aria-hidden="true"><path d={OLA} /></svg>
      <svg className="ic__ola" viewBox="0 0 2880 140" preserveAspectRatio="none" aria-hidden="true"><path d={OLA} /></svg>

      <div className="ic__texto" key={s.id} role="group" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${n}: ${s.nombre}`}>
        <h1 aria-label={s.titulo}>
          {palabras.map((p, k) => <span key={k} className="ic__palabra" aria-hidden="true"><span style={{ "--k": k }}>{p}</span></span>)}
        </h1>
        <p>{s.texto}</p>
        <div className="ic__acciones">
          <Link to="/catalogo" className="ic__btn">Ver monturas</Link>
          <Link to="/contacto" className="ic__btn ic__btn--linea">Agendar examen</Link>
        </div>
      </div>

      <div className="ic__control">
        <button type="button" className="ic__flecha" aria-label="Estilo anterior" onClick={() => ir(i - 1, -1)}><Flecha izq /></button>
        <div className="ic__marcas">
          {SLIDES.map((x, k) => (
            <button key={x.id} type="button" className="ic__marca" aria-current={k === i} aria-label={`Ver estilo ${x.nombre}`} onClick={() => ir(k)}>
              <span className="ic__barra">{k === i && <i onAnimationEnd={() => ir(i + 1, 1)} />}</span>
            </button>
          ))}
        </div>
        <span className="ic__cual" aria-hidden="true" key={s.id}>{s.nombre}</span>
        <button type="button" className="ic__flecha" aria-label="Estilo siguiente" onClick={() => ir(i + 1, 1)}><Flecha /></button>
        <button type="button" className="ic__pausa" aria-label={pausado ? "Reproducir" : "Pausar"} onClick={() => setPausado((p) => !p)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{pausado ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h3v14H7zM14 5h3v14h-3z" />}</svg>
        </button>
      </div>
    </section>
  );
}

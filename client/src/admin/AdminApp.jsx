import { lazy, Suspense, useEffect, useState } from "react";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import "../styles/admin.css";
import { AuthProvider, CambiarPassword, Login, Recuperar, Restablecer, useAuth } from "./Auth.jsx";
import Icon, { iconoDe } from "./Icon.jsx";
import Logo from "../components/Logo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import { Skeleton, ToastProvider } from "./ui.jsx";

const page = (f) => lazy(f);
const Inicio = page(() => import("./pages/Inicio.jsx"));
const Clientes = page(() => import("./pages/Clientes.jsx"));
const ExpedienteForm = page(() => import("./pages/ExpedienteForm.jsx"));
const Expedientes = page(() => import("./pages/Expedientes.jsx"));
const ExpedienteDetalle = page(() => import("./pages/ExpedienteDetalle.jsx"));
const Citas = page(() => import("./pages/Citas.jsx"));
const Ventas = page(() => import("./pages/Ventas.jsx"));
const NuevaVenta = page(() => import("./pages/NuevaVenta.jsx"));
const VentaDetalle = page(() => import("./pages/VentaDetalle.jsx"));
const Imprimir = page(() => import("./pages/Imprimir.jsx"));
const Estadisticas = page(() => import("./pages/Estadisticas.jsx"));
const Entregas = page(() => import("./pages/Entregas.jsx"));
const Inventario = page(() => import("./pages/Inventario.jsx"));
const Compras = page(() => import("./pages/Compras.jsx"));
const Dashboard = page(() => import("./pages/Dashboard.jsx"));
const Sistema = page(() => import("./pages/Sistema.jsx"));
const Reportes = page(() => import("./pages/Reportes.jsx"));
const Catalogos = page(() => import("./pages/Catalogos.jsx"));
const Empresa = page(() => import("./pages/Empresa.jsx"));
const CatalogoWeb = page(() => import("./pages/CatalogoWeb.jsx"));
const Perfil = page(() => import("./pages/Perfil.jsx"));
const Caja = page(() => import("./pages/Caja.jsx"));
const Cotizador = page(() => import("./pages/Cotizador.jsx"));
const Tienda = page(() => import("./pages/Tienda.jsx"));
const Cotizaciones = page(() => import("./pages/Cotizaciones.jsx"));
const CotizacionDetalle = page(() => import("./pages/CotizacionDetalle.jsx"));

// Mismos grupos del sistema anterior; cada enlace solo aparece si el rol tiene el módulo.
const MENU = [
  { to: "/admin", label: "Inicio", modulo: "inicio", end: true, icon: "home" },
  { label: "Cliente particular", icon: "users", hijos: [
    { to: "/admin/clientes", label: "Cliente particular", modulo: "clientes", end: true },
    { to: "/admin/clientes/nuevo-expediente", label: "Nuevo expediente", modulo: "expedientes" },
    { to: "/admin/expedientes", label: "Expedientes", modulo: "expedientes" },
    { to: "/admin/citas", label: "Citas", modulo: "citas" },
  ] },
  { label: "Ventas", icon: "cart", hijos: [
    { to: "/admin/ventas", label: "Historial de ventas", modulo: "ventas", end: true },
    { to: "/admin/ventas/nueva", label: "Nueva venta", modulo: "ventas" },
    { to: "/admin/cotizaciones", label: "Cotizaciones", modulo: "ventas" },
    { to: "/admin/entregas", label: "Entregas", modulo: "entregas" },
    { to: "/admin/garantias", label: "Garantías", modulo: "entregas" },
    { to: "/admin/reclamos", label: "Reclamos", modulo: "entregas" },
  ] },
  { label: "Compras", icon: "bag", hijos: [
    { to: "/admin/compras", label: "Historial de compras", modulo: "compras", end: true },
    { to: "/admin/compras/nueva", label: "Nueva compra", modulo: "compras" },
    { to: "/admin/proveedores", label: "Proveedores", modulo: "compras" },
  ] },
  { label: "Inventario", icon: "box", hijos: [
    { to: "/admin/inventario", label: "Productos", modulo: "inventario", end: true },
    { to: "/admin/inventario/categorias", label: "Categorías", modulo: "configuracion" },
    { to: "/admin/inventario/kardex", label: "Kardex", modulo: "reportes" },
  ] },
  { to: "/admin/caja", label: "Cuadre de caja", modulo: "caja", icon: "cash" },
  { to: "/admin/estadisticas", label: "Estadísticas", modulo: "contabilidad", icon: "chart" },
  { label: "Reportes", icon: "doc", hijos: [
    { to: "/admin/reportes/ventas", label: "Ventas", modulo: "reportes" },
    { to: "/admin/reportes/compras", label: "Compras", modulo: "reportes" },
    { to: "/admin/reportes/inventario", label: "Inventario", modulo: "reportes" },
    { to: "/admin/reportes/utilidades", label: "Utilidades", modulo: "reportes" },
  ] },
  { label: "Configuración", icon: "sliders", hijos: [
    { to: "/admin/config/empresa", label: "Datos de la empresa", modulo: "configuracion" },
    { to: "/admin/config/tipos-documento", label: "Tipos de documento", modulo: "configuracion" },
    { to: "/admin/config/tipos-pago", label: "Tipos de pago", modulo: "configuracion" },
    { to: "/admin/config/tienda", label: "Personalizar tienda", modulo: "configuracion" },
    { to: "/admin/config/catalogo-web", label: "Catálogo web", modulo: "configuracion" },
    { to: "/admin/consultas", label: "Mensajes del sitio", modulo: "consultas" },
  ] },
  { label: "Seguridad", icon: "shield", hijos: [
    { to: "/admin/usuarios", label: "Usuarios", modulo: "usuarios" },
    { to: "/admin/sesiones", label: "Sesiones activas", modulo: "usuarios" },
    { to: "/admin/auditoria", label: "Auditoría", modulo: "auditoria" },
  ] },
];

// Sección fija de la barra lateral: título y sus pantallas.
function Seccion({ titulo, enlaces }) {
  return (
    <li className="side__sec">
      <p className="side__title">{titulo}</p>
      <ul>{enlaces.map((h) => <li key={h.to}><NavLink to={h.to} end={h.end}><span className="side__label"><Icon name={iconoDe(h.to)} />{h.label}</span></NavLink></li>)}</ul>
    </li>
  );
}

// Buscador de pantallas: se escribe el nombre y se salta a ella.
function Buscador({ items }) {
  const nav = useNavigate();
  const pantallas = items.flatMap((m) => (m.hijos ? m.hijos.map((h) => ({ ...h, nombre: h.label === m.label ? h.label : `${h.label} · ${m.label}` })) : [{ ...m, nombre: m.label }]));
  const ir = (e, exacto) => {
    const t = e.target.value.trim().toLowerCase(); if (!t) return;
    const p = pantallas.find((x) => x.nombre.toLowerCase() === t) ?? (exacto ? null : pantallas.find((x) => x.nombre.toLowerCase().includes(t)));
    if (p) { nav(p.to); e.target.value = ""; e.target.blur(); }
  };
  return (
    <div className="buscador">
      <Icon name="search" size={16} />
      <input type="search" list="pantallas" aria-label="Ir a una pantalla" placeholder="Ir a…" onChange={(e) => ir(e, true)} onKeyDown={(e) => e.key === "Enter" && ir(e)} />
      <datalist id="pantallas">{pantallas.map((p) => <option key={p.to} value={p.nombre} />)}</datalist>
    </div>
  );
}

function Shell() {
  const { user, logout, tiene } = useAuth();
  const [menu, setMenu] = useState(false);
  const [pass, setPass] = useState(false);
  const [angosta, setAngosta] = useState(() => localStorage.getItem("optica:barra-oculta") === "1");
  useEffect(() => { localStorage.setItem("optica:barra-oculta", angosta ? "1" : "0"); }, [angosta]);
  const [oculto, setOculto] = useState(() => localStorage.getItem("optica:ocultar-montos") === "1");
  useEffect(() => { localStorage.setItem("optica:ocultar-montos", oculto ? "1" : "0"); }, [oculto]);
  const { pathname } = useLocation();
  const nav = useNavigate();
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => { document.title = "Sistema | Óptica 2020"; }, []);
  if (user === undefined) return <div className="boot"><Skeleton rows={4} /></div>;
  const publica = pathname.endsWith("/recuperar") ? "recuperar" : pathname.endsWith("/restablecer") ? "restablecer" : null;
  if (!user) return publica === "recuperar" ? <Recuperar /> : publica === "restablecer" ? <Restablecer /> : <Login />;
  if (publica) return <Navigate to="/admin" replace />;
  const items = MENU
    .map((m) => (m.hijos ? { ...m, hijos: m.hijos.filter((h) => tiene(h.modulo)) } : m))
    .filter((m) => (m.hijos ? m.hijos.length : tiene(m.modulo)));
  const iniciales = `${user.nombres[0] ?? ""}${user.apellidos[0] ?? ""}`;
  return (
    <div className={`shell ${oculto ? "montos-ocultos" : ""} ${angosta ? "sin-barra" : ""}`}>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <header className="topbar">
        <button type="button" className="topbar__menu" aria-expanded={menu} aria-controls="lateral" aria-label="Menú" onClick={() => setMenu((m) => !m)}><Icon name={menu ? "x" : "menu"} size={22} /></button>
        <button type="button" className="abtn abtn--ghost btn-ico topbar__panel" aria-pressed={angosta} aria-label={angosta ? "Mostrar menú lateral" : "Ocultar menú lateral"} title={angosta ? "Mostrar menú" : "Ocultar menú"} onClick={() => setAngosta((v) => !v)}><Icon name="panel" /></button>
        <Buscador items={items} />
        <div className="quick">
          {tiene("expedientes") && <Link to="/admin/clientes/nuevo-expediente" className="abtn abtn--ghost"><Icon name="plus" size={16} />Nuevo expediente</Link>}
          {tiene("ventas") && <Link to="/admin/ventas/nueva" className="abtn abtn--primary"><Icon name="plus" size={16} />Nueva venta</Link>}
        </div>
        <div className="topbar__user">
          <button type="button" className="who" onClick={() => nav("/admin/perfil")} aria-label="Mi perfil">
            {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="avatar" /> : <span className="avatar avatar--txt">{iniciales}</span>}
            <span className="who__txt"><strong>{user.nombres} {user.apellidos}</strong><small>{user.rol === "gerente" ? "Administrador financiero" : user.rol}</small></span>
          </button>
          <button type="button" className="abtn abtn--ghost btn-ico" aria-pressed={oculto} onClick={() => setOculto((v) => !v)} aria-label={oculto ? "Ver montos" : "Ocultar montos"} title={oculto ? "Ver montos" : "Ocultar montos (cuando hay un cliente mirando)"}><Icon name={oculto ? "eyeOff" : "eye"} /></button>
          <ThemeToggle />
          <button type="button" className="abtn abtn--ghost btn-ico" onClick={() => setPass(true)} aria-label="Cambiar contraseña" title="Cambiar contraseña"><Icon name="key" /></button>
          <button type="button" className="abtn abtn--ghost btn-ico" onClick={() => logout()} aria-label="Salir" title="Cerrar sesión"><Icon name="out" /></button>
        </div>
      </header>
      <nav id="lateral" className="side" data-open={menu} aria-label="Sistema">
        <div className="side__brand"><Logo size={44} /><span>Óptica 2020</span></div>
        <ul className="side__list">
          <Seccion titulo="Principal" enlaces={items.filter((m) => !m.hijos)} />
          {items.filter((m) => m.hijos).map((m) => <Seccion key={m.label} titulo={m.label} enlaces={m.hijos} />)}
        </ul>
        <div className="side__foot"><a className="side__site" href="/" target="_blank" rel="noopener noreferrer">Ver sitio público</a></div>
      </nav>
      <main id="contenido" className="content">
        <ErrorBoundary resetKey={pathname} home="/admin"><Suspense fallback={<Skeleton />}>{!user.debeCambiarPassword && <Outlet />}</Suspense></ErrorBoundary>
      </main>
      {(pass || user.debeCambiarPassword) && <CambiarPassword forzado={user.debeCambiarPassword} onClose={() => setPass(false)} />}
    </div>
  );
}

function Guard({ modulo, children }) {
  const { tiene } = useAuth();
  return tiene(modulo) ? children : <Navigate to="/admin" replace />;
}
const g = (modulo, el) => <Guard modulo={modulo}>{el}</Guard>;

export default function AdminApp() {
  useEffect(() => { document.documentElement.classList.add("js"); }, []);
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="recuperar" element={<Shell />} />
          <Route path="restablecer" element={<Shell />} />
          <Route element={<Shell />}>
            <Route index element={<Inicio />} />
            <Route path="perfil" element={<Perfil />} />
            <Route path="dashboard" element={g("dashboard", <Dashboard />)} />
            <Route path="clientes" element={g("clientes", <Clientes />)} />
            <Route path="clientes/nuevo-expediente" element={g("expedientes", <ExpedienteForm />)} />
            <Route path="expedientes" element={g("expedientes", <Expedientes />)} />
            <Route path="expedientes/:id" element={g("expedientes", <ExpedienteDetalle />)} />
            <Route path="expedientes/:id/editar" element={g("expedientes", <ExpedienteForm />)} />
            <Route path="citas" element={g("citas", <Citas />)} />
            <Route path="ventas" element={g("ventas", <Ventas />)} />
            <Route path="ventas/nueva" element={g("ventas", <NuevaVenta />)} />
            <Route path="ventas/:id" element={g("ventas", <VentaDetalle />)} />
            <Route path="ventas/:id/imprimir" element={g("ventas", <Imprimir />)} />
            <Route path="cotizaciones" element={g("ventas", <Cotizaciones />)} />
            <Route path="cotizaciones/nueva" element={g("ventas", <Cotizador />)} />
            <Route path="cotizaciones/:id/editar" element={g("ventas", <Cotizador />)} />
            <Route path="cotizaciones/:id" element={g("ventas", <CotizacionDetalle />)} />
            <Route path="caja" element={g("caja", <Caja />)} />
            <Route path="estadisticas" element={g("contabilidad", <Estadisticas />)} />
            <Route path="entregas" element={g("entregas", <Entregas vista="entregas" />)} />
            <Route path="garantias" element={g("entregas", <Entregas vista="garantias" />)} />
            <Route path="reclamos" element={g("entregas", <Entregas vista="reclamos" />)} />
            <Route path="compras" element={g("compras", <Compras vista="historial" />)} />
            <Route path="compras/nueva" element={g("compras", <Compras vista="nueva" />)} />
            <Route path="proveedores" element={g("compras", <Compras vista="proveedores" />)} />
            <Route path="inventario" element={g("inventario", <Inventario />)} />
            <Route path="inventario/categorias" element={g("configuracion", <Catalogos tipo="categorias" />)} />
            <Route path="inventario/kardex" element={g("reportes", <Reportes vista="kardex" />)} />
            <Route path="reportes/:vista" element={g("reportes", <Reportes />)} />
            <Route path="config/empresa" element={g("configuracion", <Empresa />)} />
            <Route path="config/tipos-documento" element={g("configuracion", <Catalogos tipo="tipos-documento" />)} />
            <Route path="config/tipos-pago" element={g("configuracion", <Catalogos tipo="tipos-pago" />)} />
            <Route path="config/tienda" element={g("configuracion", <Tienda />)} />
            <Route path="config/catalogo-web" element={g("configuracion", <CatalogoWeb />)} />
            <Route path="consultas" element={g("consultas", <Sistema vista="consultas" />)} />
            <Route path="usuarios" element={g("usuarios", <Sistema vista="usuarios" />)} />
            <Route path="sesiones" element={g("usuarios", <Sistema vista="sesiones" />)} />
            <Route path="auditoria" element={g("auditoria", <Sistema vista="auditoria" />)} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}

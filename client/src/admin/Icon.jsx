const P = {
  panel: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16",
  key: "M14 10a5 5 0 1 0-4.6 5L11 17h2v2h2v2h4v-3l-5.3-5.3c.2-.8.3-1.7.3-2.7zM7.5 8.5h.01",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4",
  tag: "M3 12V4h8l10 10-8 8zM7.5 8.5h.01",
  truck: "M2 6h11v10H2zM13 9h4l4 4v3h-8M6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  mail: "M3 5h18v14H3zM3 7l9 7 9-7",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01",
  home: "M3 11 12 3l9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  cash: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9h.01M18 15h.01",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  eyeOff: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3.2 4.100M6.600 6.600A17 17 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 4.400-1M9.900 9.900a3 3 0 0 0 4.200 4.200",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  cart: "M6 6h15l-2 9H8zM6 6 5 3H2M9 20h.01M18 20h.01",
  box: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  bag: "M5 7h14l1 13H4zM9 7a3 3 0 0 1 6 0",
  doc: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5",
  sliders: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 6h.01M9 12h.01M17 18h.01",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  chevron: "m6 9 6 6 6-6",
  menu: "M4 6h16M4 12h16M4 18h16",
  x: "M6 6l12 12M18 6 6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14",
  print: "M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  out: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
};
// Un icono por pantalla: lo usan la barra lateral y el encabezado de cada página.
const RUTAS = [
  ["/admin/clientes/nuevo-expediente", "plus"], ["/admin/clientes", "users"], ["/admin/expedientes", "eye"], ["/admin/citas", "calendar"],
  ["/admin/ventas/nueva", "plus"], ["/admin/ventas", "cart"], ["/admin/cotizaciones", "tag"], ["/admin/entregas", "truck"], ["/admin/garantias", "shield"], ["/admin/reclamos", "help"],
  ["/admin/compras/nueva", "plus"], ["/admin/compras", "bag"], ["/admin/proveedores", "truck"],
  ["/admin/inventario/categorias", "tag"], ["/admin/inventario/kardex", "doc"], ["/admin/inventario", "box"],
  ["/admin/caja", "cash"], ["/admin/estadisticas", "chart"], ["/admin/dashboard", "chart"], ["/admin/reportes", "doc"],
  ["/admin/config/tienda", "sliders"], ["/admin/config/catalogo-web", "globe"], ["/admin/config", "sliders"], ["/admin/consultas", "mail"],
  ["/admin/usuarios", "users"], ["/admin/sesiones", "key"], ["/admin/auditoria", "shield"], ["/admin/perfil", "user"],
];
export const iconoDe = (ruta) => RUTAS.find(([r]) => ruta === r || ruta.startsWith(`${r}/`))?.[1] ?? "home";

export default function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="icon">
      <path d={P[name]} />
    </svg>
  );
}

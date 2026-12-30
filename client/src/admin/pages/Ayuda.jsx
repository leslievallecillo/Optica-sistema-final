import { Link } from "react-router-dom";
import { useTitle } from "../../lib/hooks.js";
import { PageHead } from "../ui.jsx";

const TAREAS = [
  { t: "Registrar a un cliente y su examen", pasos: ["En el menú, abre Clientes y elige Nuevo expediente (o usa el botón de arriba).", "Escribe nombre, cédula, dirección y teléfono. Si el cliente ya existe, elígelo con la búsqueda.", "Llena el cuadro de refracción (OD y OI), elige tipo de lente, material y tratamiento.", "Busca la montura por tipo de aro o color y revisa el código. Guarda."], a: ["/admin/clientes/nuevo-expediente", "Nuevo expediente"] },
  { t: "Hacer una venta", pasos: ["Abre Nueva venta y busca al cliente por nombre o cédula.", "Pulsa Importar examen: el lente, su resumen y el precio del tratamiento se agregan solos.", "Agrega aros u otros productos con la búsqueda.", "Escribe el adelanto, o pulsa el botón 50 % para calcularlo. El restante aparece solo."], a: ["/admin/ventas/nueva", "Nueva venta"] },
  { t: "Cobrar el saldo y entregar los lentes", pasos: ["En Ventas, abre el historial y entra a la venta para registrar un pago.", "En Entregas, avanza el estado: taller, solicitado, en proceso, terminado.", "Solo se entrega cuando el saldo está en cero. Al entregar empieza la garantía."], a: ["/admin/entregas", "Entregas"] },
  { t: "Agregar un producto con su foto", pasos: ["Abre Inventario, Productos y pulsa Nuevo producto.", "Elige la categoría, escribe código, modelo, color y precio.", "Sube la foto: se reduce sola. Marca Mostrar en el catálogo público y guarda."], a: ["/admin/inventario", "Inventario"] },
  { t: "Cambiar el logo o los datos de la óptica", pasos: ["Abre Configuración y Datos de la empresa.", "Sube el logo nuevo (mejor PNG con fondo transparente). Cambia al instante en el sitio y en el sistema.", "Teléfono, WhatsApp, dirección y horario también se actualizan en el sitio público."], a: ["/admin/config/empresa", "Datos de la empresa"] },
  { t: "Poner promociones o destacados en la portada", pasos: ["Abre Configuración y Catálogo web.", "Pulsa Nueva pieza, elige la sección, escribe el título y sube la imagen.", "Marca Visible en el sitio público."], a: ["/admin/config/catalogo-web", "Catálogo web"] },
  { t: "Agendar una cita", pasos: ["Abre Citas, elige la fecha y el cliente.", "Escoge un turno libre. El horario es de lunes a viernes de 9 a 6 y sábados de 9 a 3."], a: ["/admin/citas", "Citas"] },
  { t: "Cuadrar la caja al final del día", pasos: ["Abre Cuadre de caja.", "Registra los gastos del día, revisa lo cobrado y anota otras entradas o salidas de efectivo.", "Cuenta el dinero y escribe el total; si hay diferencia, explica por qué.", "Pulsa Cerrar caja."], a: ["/admin/caja", "Cuadre de caja"] },
  { t: "Hacer una cotización", pasos: ["Abre Ventas, Cotizaciones y pulsa Nueva cotización.", "Elige o escribe al cliente, el lente y la montura: el precio se pone solo.", "Guárdala y luego imprímela o envíala por WhatsApp.", "Si el cliente acepta, pulsa Convertir en venta."], a: ["/admin/cotizaciones", "Cotizaciones"] },
];

export default function Ayuda() {
  useTitle("Cómo se usa el sistema");
  return (
    <>
      <PageHead title="Cómo se usa el sistema" sub="Los pasos de las tareas de todos los días. El modo claro u oscuro se cambia con el botón de la luna o el sol, arriba a la derecha." />
      <ol className="help">
        {TAREAS.map((x) => (
          <li key={x.t} className="panel">
            <h2>{x.t}</h2>
            <ol>{x.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
            <Link to={x.a[0]} className="abtn abtn--ghost">Ir a {x.a[1]}</Link>
          </li>
        ))}
      </ol>
    </>
  );
}

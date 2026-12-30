// Datos base del sistema. Lo marcado como "provisional" se debe confirmar con el negocio.

export const configuracion = [
  ["negocio_nombre", "Óptica 2020", "Nombre comercial"],
  ["negocio_lema", "Examen visual, monturas y lentes a tu medida", "Frase del sitio público"],
  ["moneda_simbolo", "C$", "Símbolo de moneda (córdobas)"],
  ["direccion", "Supermercado La Colonia Monseñor Lezcano, 2c. al Norte, 1c. al oeste.", "Dirección del local"],
  ["ruc", "0012007940018Q", "Número RUC de la óptica"],
  ["telefono", "(505) 2233-4455", "Teléfono (tomado del sistema anterior)"],
  ["whatsapp", "50588776655", "WhatsApp, solo dígitos con código de país (tomado del sistema anterior)"],
  ["correo", "info@optica2020.com", "Correo de contacto (tomado del sistema anterior)"],
  ["mision", "Mejorar la calidad de vida mediante soluciones visuales integrales y atención personalizada.", "Misión"],
  ["vision", "Ser líderes en innovación óptica y servicio excepcional en nuestra comunidad.", "Visión"],
  ["compromiso", "Calidad garantizada en cada producto y atención dedicada a cada cliente.", "Compromiso"],
  ["horario", "Lunes a viernes de 9:00 a 18:00, sábados de 9:00 a 15:00", "Horario de atención y de citas"],
  ["renovacion_meses", "12", "Meses para recordar la renovación de lentes (provisional)"],
  ["garantia_meses", "6", "Meses de garantía de los lentes (provisional)"],
  ["porcentaje_adelanto", "50", "Porcentaje sugerido de adelanto"],
];

export const proveedores = ["Jigal"];

export const tiposPago = ["Efectivo", "Tarjeta", "Transferencia"];
export const tiposDocumento = ["Recibo", "Factura"];

// PRECIOS PROVISIONALES (el negocio aún no entregó los reales). En córdobas.
export const tiposLente = [
  { codigo: "monofocal", nombre: "Monofocal", precio: 600, orden: 1 },
  { codigo: "bifocal_ft", nombre: "Bifocal FT", precio: 900, orden: 2 },
  { codigo: "bifocal_semi", nombre: "Bifocal Semi", precio: 800, orden: 3 },
  { codigo: "progresivo_convencional", nombre: "Progresivo Convencional", precio: 1800, orden: 4 },
  { codigo: "progresivo_digital", nombre: "Progresivo Digital", precio: 2800, orden: 5 },
];
export const materialesLente = [
  { codigo: "CR-39", nombre: "CR-39", recargo: 0 },
  { codigo: "Policarbonato", nombre: "Policarbonato", recargo: 300 },
];
export const tratamientos = [
  { nombre: "Blanco", precio: 0 },
  { nombre: "Antirreflejo", precio: 300 },
  { nombre: "Blue Ray AR", precio: 500 },
  { nombre: "Transitions", precio: 900 },
  { nombre: "Transitions AR", precio: 1200 },
  { nombre: "Blue Ray Transitions", precio: 1400 },
  { nombre: "Darksitions", precio: 1000 },
  { nombre: "Espejado Polarizado", precio: 1100 },
];

export const categorias = [
  { slug: "aros", nombre: "Aros", descripcion: "Monturas para lentes con receta y de sol.", orden: 1 },
  { slug: "estuches", nombre: "Estuches", descripcion: "Estuches y fundas para proteger tus lentes.", orden: 2 },
  { slug: "lanillas", nombre: "Lanillas", descripcion: "Paños de limpieza.", orden: 3 },
  { slug: "spray-de-limpieza", nombre: "Spray de limpieza", descripcion: "Limpiador para lentes.", orden: 4 },
  { slug: "cordones", nombre: "Cordones", descripcion: "Cordones para lentes.", orden: 5 },
  { slug: "nariceras", nombre: "Nariceras", descripcion: "Nariceras de repuesto.", orden: 6 },
  { slug: "tornillos", nombre: "Tornillos", descripcion: "Tornillos de repuesto.", orden: 7 },
];

export const servicios = [
  { slug: "examenes-de-cortesia", nombre: "Exámenes de cortesía", orden: 1, duracion: 30,
    resumen: "Evaluación visual completa sin costo adicional con cualquier compra.",
    detalle: "Realizada por profesionales certificados. Recibes tu receta por escrito." },
  { slug: "garantias-extendidas", nombre: "Garantías extendidas", orden: 2, duracion: 15,
    resumen: "Todos nuestros productos incluyen garantía contra defectos de fabricación.",
    detalle: "Si tienes un problema con tus lentes, tráelos y lo revisamos." },
  { slug: "reparaciones-especializadas", nombre: "Reparaciones especializadas", orden: 3, duracion: 15,
    resumen: "Reparación de armazones, cambio de cristales, ajustes y mantenimiento preventivo.",
    detalle: "Servicio técnico para que tus lentes sigan como nuevos." },
];

export const promociones = [
  { slug: "segundo-par", titulo: "Segundo par", destacado: "Descuento en el segundo par",
    resumen: "Al comprar una montura con lentes, llévate un segundo par con descuento.", condiciones: "Promoción de ejemplo. Condiciones por definir." },
  { slug: "estudiantes", titulo: "Estudiantes", destacado: "Descuento con carné",
    resumen: "Descuento en monturas presentando carné de estudiante vigente.", condiciones: "Promoción de ejemplo. Condiciones por definir." },
];

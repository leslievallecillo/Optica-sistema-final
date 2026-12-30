# Óptica 2020

Sitio público (catálogo) y sistema interno de gestión. Stack: React + Vite, Node.js + Express, PostgreSQL.
Es la remodelación del sistema anterior en C#/MySQL; se rediseñó la base de datos y todas las pantallas.

## Ejecutar en local

```powershell
npm install
npm run dev:db        # PostgreSQL de desarrollo (puerto 5433); deja esta terminal abierta
```

En otra terminal:

```powershell
npm run db:setup      # crea las tablas, importa el inventario y crea el administrador
npm run dev           # API en :4000 y web en :5173
```

- Sitio público: http://localhost:5173
- Sistema: http://localhost:5173/admin

Con Docker en lugar de `dev:db`: `docker compose up -d` (mismo puerto 5433).

### Administrador inicial

`db:setup` crea el administrador con el correo de `SEED_ADMIN_EMAIL` (por defecto `leslievallecillo52@gmail.com`). La contraseña sale de `SEED_ADMIN_PASSWORD` en `.env`
(si no existe, se genera una al azar y se imprime una sola vez). Al entrar se obliga a cambiarla.
Para restablecerla: `npm run admin:reset -- "NuevaClave123" correo@ejemplo.com`.

Para empezar de cero (solo desarrollo): `npm run db:reset` y luego `npm run db:setup`.

## Módulos del sistema

Los mismos grupos del sistema anterior; solo cambiaron los que pidió la óptica.

| Grupo | Pantallas |
|---|---|
| Inicio | Resumen del negocio (ventas, compras, por cobrar, inventario) y, debajo, próximas citas y renovaciones |
| Estadísticas | Ventas, ticket promedio, cobros, utilidad, lo que más se vende, vendedores, días fuertes e inventario |
| Clientes | Clientes, **Nuevo expediente**, **Expedientes** y Citas, como módulos separados |
| Ventas | Historial, Nueva venta, Entregas, Garantías y Reclamos |
| Compras | Historial (con detalle y anulación), Nueva compra y Proveedores |
| Inventario | Productos, Categorías y Kardex |
| Reportes | Ventas, Compras, Inventario y Utilidades, con filtros, impresión o PDF y exportación a CSV |
| Configuración | Datos de la empresa (con logo), Tipos de documento, Tipos de pago, Catálogo web (imágenes para la portada y promociones) y Mensajes del sitio |
| Seguridad | Usuarios, Sesiones activas (cierre forzado) y Auditoría |
| Perfil | Datos propios y foto. Recuperación de contraseña por correo desde el inicio de sesión |

Lo que cambió respecto al sistema anterior, por pedido de la óptica:

- **Nuevo expediente:** cliente (nuevo o existente) y expediente en un solo formulario. Cuadro de refracción OD/OI con ESF, CIL, EJE, ADD, PRISMA, AV, DP y ALT. Tipo de lente, material (varios), tratamiento (uno, predefinido y sin módulo), observaciones y montura por búsqueda con código de aro editable.
- **Expedientes:** una sola barra de búsqueda (cliente, beneficiario, cédula, número), más recientes primero.
- **Citas:** lunes a viernes 9:00 a 18:00, sábados 9:00 a 15:00, turnos de 30 minutos; validado en el servidor y en la base.
- **Ventas:** al elegir al cliente se carga solo lo que lleva (su expediente más reciente: lente y aro, con el precio calculado). Adelanto editable con botón "50 %", restante automático y estado de pago (Pendiente, Parcial, Pagada, Anulada).
- **Cobrar el restante:** botón en cada venta con saldo; calcula el vuelto cuando se paga en efectivo. Se puede cobrar en partes.
- **Comprobantes:** Recibo (ticket), Factura (carta, con IVA 15 % informativo), Proforma y Comprobante de pago. Desde Ventas > Imprimir.
- **Anular y reactivar:** al anular se devuelven los productos al inventario y se cancelan las órdenes de lentes, con opción de devolver lo pagado. Un administrador o gerente puede reactivar la venta si fue un error.
- **Empresa y personas:** una persona puede pertenecer a una empresa cliente; la empresa muestra sus personas y el descuento corporativo se aplica a todas.
- **Inventario:** foto del producto en la lista y alertas de stock bajo y agotados.
- **Inventario:** el Excel de 2026 (62 productos) y las siete categorías: aros, estuches, lanillas, spray de limpieza, cordones, nariceras y tornillos.

### Herramientas de mostrador

- **Cuadre de caja:** un cierre por día (solo efectivo), con diferencia y motivo. Administrador o gerente pueden reabrirlo.
- **Cotizaciones:** se guardan con número y vigencia, toman el precio del inventario, se imprimen en hoja propia y se convierten en venta.
- **Gastos:** se registran en Cuadre de caja.
- **Personalizar tienda** (Configuración): color, anuncio, portada, banner, catálogo, WhatsApp, pie y datos para Google.
- **WhatsApp:** desde una venta, Entregas, Renovaciones y las cotizaciones se abre el mensaje ya redactado; la persona lo envía.
- **Entrega prometida:** fecha opcional por lente, con aviso de atrasos.
- **Requiere atención** (Inicio) y **Ocultar montos** (barra superior).

### Recuperar contraseña por correo

Define `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` y `SMTP_FROM` en `.env`. Sin SMTP, el enlace de recuperación (vale 15 minutos) se imprime en la consola del servidor.

## Datos de prueba (solo desarrollo)

```powershell
npm run db:demo
```

Carga unos 20 registros por módulo: usuarios, clientes, expedientes, citas, ventas, entregas, garantías, reclamos, proveedores, compras, mensajes del sitio, catálogo web y auditoría. También completa precios, colores y fotos de ejemplo (dibujos SVG en `client/public/demo`) de los aros del Excel.
Los usuarios de prueba usan la contraseña `Demo-Optica-2026` (el correo de cada uno se ve en Seguridad > Usuarios). No se ejecuta si `NODE_ENV=production`. Para borrarlos: `npm run db:reset`, `npm run db:setup`, y `npm run admin:reset -- "<contraseña>"`.

## Entrar con Google (opcional)

1. En [Google Cloud Console](https://console.cloud.google.com/apis/credentials) crea un **ID de cliente de OAuth** de tipo "Aplicación web".
2. En "Orígenes de JavaScript autorizados" agrega `http://localhost:5173` y `http://localhost` (y tu dominio al publicar).
3. Pega el ID en `GOOGLE_CLIENT_ID=` del archivo `.env` y reinicia el servidor.

Solo entran los correos que ya son usuarios activos en Seguridad > Usuarios; Google no crea cuentas.

## Imágenes y logo

- El logo se cambia en **Configuración > Datos de la empresa**; allí mismo se puede volver al original.
- Las fotos de productos y del catálogo web se suben desde el sistema. El navegador las reduce a WebP (máx. 1400 px) antes de enviarlas.
- image2url.com: no ofrece subida automática gratis (su API es de pago y solo tiene herramientas de conversión). Se usa a mano: subes la foto en https://www.image2url.com/es (gratis, hasta 2 MB y 5 al día sin cuenta), copias el enlace y lo pegas en el campo "o pega el enlace de una imagen ya subida" que tienen todos los campos de imagen del sistema.
- Subida automática gratuita: crea una cuenta en ImgBB, copia tu clave en https://api.imgbb.com y ejecuta `npm run imagenes`, que sube una imagen de prueba y guarda `IMGBB_API_KEY` en `.env`. También se admite Cloudinary (`CLOUDINARY_*`). Sin ninguno no se aceptan archivos (nada se guarda en el equipo); solo enlaces.
- Modo claro y oscuro: botón en el sitio y en el sistema; recuerda la elección de cada persona.
- Guía para el personal dentro del sistema: **Cómo se usa el sistema**.

## Estructura

```
client/   React (sitio público en src/pages, sistema en src/admin, cargado solo en /admin)
server/   Express
  src/db/migrations/001_schema.sql   esquema completo
  src/db/seed.js, inventario-2026.json   datos iniciales (importados del Excel)
  src/middleware/auth.js             sesiones, roles, CSRF, auditoría
  src/modules/                       catálogo público y contenido
  src/modules/admin/                 un archivo por módulo del sistema
```

## Seguridad y rendimiento

- Contraseñas con scrypt; sesión en cookie httpOnly (SameSite=Lax, Secure en producción), token guardado como hash, 12 h de vigencia.
- Bloqueo por 15 minutos tras 5 intentos fallidos; limitación de peticiones; cabecera anti-CSRF en toda escritura.
- Permisos por rol en el servidor; auditoría de acciones.
- Consultas parametrizadas, validación con zod, transacciones en ventas, compras y entregas.
- Triggers mantienen consistentes el stock (desde el kardex) y el saldo de cada venta (desde los pagos).
- Índices en búsquedas y filtros, paginación en todos los listados, pantallas del sistema cargadas por demanda.

## Fotos del catálogo

Las fotos de `client/public/img/catalogo/` vienen de Pexels (licencia gratuita para uso comercial, sin atribución obligatoria). Son fotos de **referencia**: se asignan por forma, material y color, así que no son las monturas exactas de la óptica. `npm run db:fotos` las asigna a los productos que no tienen foto; se cambian una por una desde Inventario (subiendo la foto o pegando un enlace). Lanillas, cordones, nariceras y tornillos no tienen foto y muestran un marcador.

## Reportes impresos

Cada reporte (Ventas, Compras, Inventario, Utilidades, Kardex) se imprime con su propio documento: membrete con logo y datos de la óptica, filtros aplicados, cifras clave, tabla con encabezado repetido, número de página y líneas de firma. Se imprime en hoja A4 horizontal; para PDF, elegir "Guardar como PDF" en el diálogo de impresión.

## Utilidad: cómo se calcula

Ingresos = lo cobrado a clientes en el período. Egresos = compras registradas + gastos (alquiler, servicios, salarios…). Utilidad = ingresos menos egresos. Se quitaron el balance general, el estado de resultados y las cuentas.

## Valores provisionales (cámbialos cuando la óptica los confirme)

- Moneda: córdobas (C$).
- Precios de tipos de lente, materiales y tratamientos: tabla `tipos_lente`, `materiales_lente`, `tratamientos`.
- Renovación a 12 meses, garantía de 6 meses, adelanto sugerido 50 %: tabla `configuracion`.
- Los reportes de utilidades descuentan el costo de los productos vendidos; el costo de fabricación del lente no se registra todavía.
- El Excel no trae precio de venta: los productos salen "por definir" hasta cargarlos en Inventario.
- Dirección, teléfono y horario del sitio público: tabla `configuracion`, pendientes de confirmar.

## Validaciones de datos

Todo dato de texto o número se revisa en el navegador (máscaras al escribir) y otra vez en el servidor (`server/src/utils/validar.js`).

- **Cédula:** `MMM-DDMMAA-NNNNL`. Se revisa que el municipio exista, que la fecha de nacimiento sea real y que la letra final coincida (resto de dividir los 13 números entre 23). La tabla de municipios (`server/src/utils/municipios-ni.js`) viene de un paquete de terceros porque el CSE no la publica: conviene que la óptica confirme las cédulas reales.
- **Teléfono:** 8 números; el primero 2 (convencional) o 5, 7, 8 (celular). Se guarda como `0000-0000`. Los prefijos 5 y 7 salen del uso común, no de una norma que haya podido confirmar.
- **Únicos:** cédula, RUC, teléfono y correo no se repiten entre clientes activos. La dirección sí puede repetirse (familiares).
- **Texto:** sin símbolos raros y con un solo espacio entre palabras. Las observaciones del expediente solo admiten letras.
- Al guardar un cliente (persona) se crea su expediente automáticamente.

## Exportar reportes a Excel

En Reportes, el botón "Descargar Excel" genera un archivo .xlsx real (no CSV): encabezado de la empresa, filtros aplicados, tarjetas de totales, tabla con filtros y filas alternadas, importes con formato `C$` (como número, para poder sumarlos), fechas con formato de fecha, primera fila fija y A4 horizontal al imprimir. Lo arma el servidor (`POST /api/admin/reportes/excel`, librería `exceljs`).

## Redes, mapa e imágenes de la portada

En Configuración > Datos de la empresa se cargan Facebook, Instagram y TikTok (solo se aceptan enlaces de esos dominios por https) y, opcionalmente, el enlace de «Insertar un mapa» de Google Maps. Sin ese enlace, el mapa de «Visítanos» se arma con la dirección. También se cambian ahí la foto de la portada y la de «Nosotros»: se pega el enlace de una imagen alojada en image2url.com (así no ocupa espacio en el servidor) o se sube el archivo. El sitio público solo muestra las redes que estén cargadas.

## Sesiones y usuario de prueba

- Cada usuario puede tener **una sola sesión abierta**: si entra desde otro dispositivo o navegador, la sesión anterior se cierra y ahí aparece el aviso "se inició sesión con tu usuario en otro dispositivo".
- La sesión se cierra sola tras **30 minutos sin usar el sistema**, a las **8 horas** como máximo y al **cerrar el navegador** (la cookie no queda guardada).
- En desarrollo se crea el usuario de prueba `prueba@optica2020.demo` (administrador) con la contraseña de los datos de demostración. No se crea en producción.

## Pruebas

Con PostgreSQL encendido (`npm run dev:db`):

```powershell
npm test -w server
```

Crean una base aparte (`optica2020_test`), la usan y la borran; tus datos no se tocan.

## Auditoría

La base de datos registra sola cada alta, cambio y baja hecha desde el sistema, con usuario, IP, fecha y los valores anteriores y nuevos. Los registros no se pueden modificar ni borrar. Se consultan en Seguridad > Auditoría.

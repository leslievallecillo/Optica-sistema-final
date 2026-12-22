-- Óptica 2020 · esquema v2 (PostgreSQL)
-- Un cliente (natural o jurídico) tiene expedientes; un expediente genera ventas de lentes que pasan por taller,
-- entrega y garantía. El inventario se mueve únicamente por kardex (movimientos_inventario).

DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS pg_trgm; EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pg_trgm no disponible; se usan índices normales'; END $$;

-- ───────────── Configuración ─────────────
CREATE TABLE configuracion (
  clave text PRIMARY KEY,
  valor text NOT NULL DEFAULT '',
  descripcion text
);

-- ───────────── Seguridad ─────────────
CREATE TABLE usuarios (
  id serial PRIMARY KEY,
  nombres text NOT NULL,
  apellidos text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('administrador','gerente','optometrista','vendedor')),
  activo boolean NOT NULL DEFAULT true,
  intentos_fallidos int NOT NULL DEFAULT 0,
  bloqueado_hasta timestamptz,
  ultimo_acceso timestamptz,
  debe_cambiar_password boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usuarios_email_uq ON usuarios (lower(email));

CREATE TABLE sesiones (
  id bigserial PRIMARY KEY,
  usuario_id int NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  ip text,
  user_agent text,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  revocada boolean NOT NULL DEFAULT false
);
CREATE INDEX sesiones_usuario_idx ON sesiones (usuario_id) WHERE NOT revocada;

CREATE TABLE auditoria (
  id bigserial PRIMARY KEY,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  accion text NOT NULL,
  entidad text,
  entidad_id text,
  detalle jsonb,
  ip text,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auditoria_fecha_idx ON auditoria (creado_en DESC);
CREATE INDEX auditoria_entidad_idx ON auditoria (entidad, entidad_id);

-- ───────────── Catálogos fijos ─────────────
CREATE TABLE tipos_pago (id serial PRIMARY KEY, nombre text NOT NULL UNIQUE, activo boolean NOT NULL DEFAULT true);
CREATE TABLE tipos_documento (id serial PRIMARY KEY, nombre text NOT NULL UNIQUE, activo boolean NOT NULL DEFAULT true);

-- Tratamientos predefinidos (sin módulo de gestión). Precios provisionales hasta que el negocio los confirme.
CREATE TABLE tratamientos (
  id serial PRIMARY KEY,
  nombre text NOT NULL UNIQUE,
  precio numeric(10,2) NOT NULL CHECK (precio >= 0),
  precio_provisional boolean NOT NULL DEFAULT true,
  orden int NOT NULL DEFAULT 0
);
CREATE TABLE tipos_lente (
  codigo text PRIMARY KEY,
  nombre text NOT NULL,
  precio_base numeric(10,2) NOT NULL CHECK (precio_base >= 0),
  precio_provisional boolean NOT NULL DEFAULT true,
  orden int NOT NULL DEFAULT 0
);
CREATE TABLE materiales_lente (
  codigo text PRIMARY KEY,
  nombre text NOT NULL,
  recargo numeric(10,2) NOT NULL DEFAULT 0 CHECK (recargo >= 0),
  precio_provisional boolean NOT NULL DEFAULT true
);

-- ───────────── Clientes ─────────────
CREATE TABLE clientes (
  id serial PRIMARY KEY,
  tipo text NOT NULL DEFAULT 'natural' CHECK (tipo IN ('natural','juridico')),
  nombre_completo text,
  cedula text,
  razon_social text,
  ruc text,
  giro_negocio text,
  representante_legal text,
  es_afiliada boolean NOT NULL DEFAULT false,
  descuento_corporativo numeric(5,2) NOT NULL DEFAULT 0 CHECK (descuento_corporativo BETWEEN 0 AND 100),
  direccion text,
  telefono text,
  correo text,
  activo boolean NOT NULL DEFAULT true,
  busqueda text NOT NULL DEFAULT '',          -- nombre, cédula, RUC y teléfono sin tildes, para buscar rápido
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CHECK ((tipo = 'natural' AND nombre_completo IS NOT NULL)
      OR (tipo = 'juridico' AND razon_social IS NOT NULL))
);
CREATE UNIQUE INDEX clientes_cedula_uq ON clientes (cedula) WHERE cedula IS NOT NULL AND cedula <> '';
CREATE UNIQUE INDEX clientes_ruc_uq ON clientes (ruc) WHERE ruc IS NOT NULL AND ruc <> '';
CREATE INDEX clientes_creado_idx ON clientes (creado_en DESC);

-- ───────────── Inventario ─────────────
CREATE TABLE categorias_producto (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  nombre text NOT NULL,
  descripcion text NOT NULL DEFAULT '',
  orden int NOT NULL DEFAULT 0
);

CREATE TABLE productos (
  id serial PRIMARY KEY,
  codigo text NOT NULL UNIQUE,                 -- código de aro / SKU
  modelo text NOT NULL,
  categoria_id int NOT NULL REFERENCES categorias_producto(id),
  color text,
  material text,
  forma text,
  genero text CHECK (genero IN ('mujer','hombre','unisex','ninos')),
  descripcion text NOT NULL DEFAULT '',
  costo numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo >= 0),
  precio_venta numeric(10,2) CHECK (precio_venta >= 0),   -- NULL = por definir
  stock int NOT NULL DEFAULT 0 CHECK (stock >= 0),
  stock_minimo int NOT NULL DEFAULT 0,
  imagen_url text,
  publicado boolean NOT NULL DEFAULT true,     -- visible en el catálogo público
  activo boolean NOT NULL DEFAULT true,
  busqueda text NOT NULL DEFAULT '',
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX productos_categoria_idx ON productos (categoria_id) WHERE activo;
CREATE INDEX productos_publico_idx ON productos (categoria_id, modelo) WHERE activo AND publicado;

CREATE TABLE movimientos_inventario (
  id bigserial PRIMARY KEY,
  producto_id int NOT NULL REFERENCES productos(id),
  tipo text NOT NULL CHECK (tipo IN ('inicial','compra','venta','devolucion','ajuste')),
  cantidad int NOT NULL CHECK (cantidad <> 0),   -- con signo: entradas +, salidas −
  costo_unitario numeric(10,2),
  referencia_tipo text,
  referencia_id int,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  nota text,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX movimientos_producto_idx ON movimientos_inventario (producto_id, creado_en DESC);

CREATE FUNCTION trg_aplicar_movimiento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE productos SET stock = stock + NEW.cantidad, actualizado_en = now() WHERE id = NEW.producto_id;
  RETURN NEW;
END $$;
CREATE TRIGGER movimientos_aplicar AFTER INSERT ON movimientos_inventario
  FOR EACH ROW EXECUTE FUNCTION trg_aplicar_movimiento();

-- ───────────── Compras ─────────────
CREATE TABLE proveedores (
  id serial PRIMARY KEY,
  nombre text NOT NULL,
  ruc text,
  telefono text,
  correo text,
  direccion text,
  activo boolean NOT NULL DEFAULT true
);
CREATE SEQUENCE compras_numero_seq;
CREATE TABLE compras (
  id serial PRIMARY KEY,
  numero text NOT NULL UNIQUE DEFAULT ('CMP-' || lpad(nextval('compras_numero_seq')::text, 6, '0')),
  proveedor_id int REFERENCES proveedores(id),
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  total numeric(12,2) NOT NULL DEFAULT 0,
  estado text NOT NULL DEFAULT 'registrada' CHECK (estado IN ('registrada','anulada')),
  nota text,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX compras_fecha_idx ON compras (fecha DESC) WHERE estado = 'registrada';
CREATE TABLE compra_detalles (
  id serial PRIMARY KEY,
  compra_id int NOT NULL REFERENCES compras(id) ON DELETE CASCADE,
  producto_id int NOT NULL REFERENCES productos(id),
  cantidad int NOT NULL CHECK (cantidad > 0),
  costo_unitario numeric(10,2) NOT NULL CHECK (costo_unitario >= 0)
);
CREATE INDEX compra_detalles_compra_idx ON compra_detalles (compra_id);

-- ───────────── Expedientes (historia visual) ─────────────
CREATE SEQUENCE expedientes_numero_seq;
CREATE TABLE expedientes (
  id serial PRIMARY KEY,
  numero text NOT NULL UNIQUE DEFAULT ('EXP-' || lpad(nextval('expedientes_numero_seq')::text, 6, '0')),
  cliente_id int NOT NULL REFERENCES clientes(id),
  beneficiario_nombre text NOT NULL,           -- quien usará los lentes (puede ser el propio cliente)
  beneficiario_cedula text,
  parentesco text,
  beneficiario_busqueda text NOT NULL DEFAULT '',
  fecha_examen date NOT NULL DEFAULT CURRENT_DATE,
  optometrista_id int REFERENCES usuarios(id) ON DELETE SET NULL,

  od_esf numeric(5,2), od_cil numeric(5,2), od_eje int CHECK (od_eje BETWEEN 0 AND 180), od_add numeric(4,2),
  od_prisma text, od_av text, od_dp numeric(4,1), od_alt numeric(4,1),
  oi_esf numeric(5,2), oi_cil numeric(5,2), oi_eje int CHECK (oi_eje BETWEEN 0 AND 180), oi_add numeric(4,2),
  oi_prisma text, oi_av text, oi_dp numeric(4,1), oi_alt numeric(4,1),

  tipo_lente text REFERENCES tipos_lente(codigo),
  materiales text[] NOT NULL DEFAULT '{}',     -- selección múltiple: CR-39, Policarbonato
  tratamiento_id int REFERENCES tratamientos(id),
  observaciones text,

  producto_id int REFERENCES productos(id),    -- montura del inventario (si existe)
  codigo_aro text,                             -- código de aro tal como se digitó (editable)

  renovar_en date,                             -- recordatorio de renovación
  estado text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto','vendido','anulado')),
  creado_por int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expedientes_cliente_idx ON expedientes (cliente_id, fecha_examen DESC);
CREATE INDEX expedientes_reciente_idx ON expedientes (fecha_examen DESC, id DESC);
CREATE INDEX expedientes_renovacion_idx ON expedientes (renovar_en) WHERE estado <> 'anulado';

-- ───────────── Ventas ─────────────
CREATE SEQUENCE ventas_numero_seq;
CREATE TABLE ventas (
  id serial PRIMARY KEY,
  numero text NOT NULL UNIQUE DEFAULT ('VTA-' || lpad(nextval('ventas_numero_seq')::text, 6, '0')),
  cliente_id int NOT NULL REFERENCES clientes(id),
  tipo_documento_id int REFERENCES tipos_documento(id),
  numero_documento text,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  descuento numeric(12,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  pagado numeric(12,2) NOT NULL DEFAULT 0,      -- lo mantiene el trigger de pagos
  estado text NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','pagada','anulada')),
  nota text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (pagado <= total OR estado = 'anulada')
);
CREATE INDEX ventas_fecha_idx ON ventas (fecha DESC, id DESC);
CREATE INDEX ventas_cliente_idx ON ventas (cliente_id);
CREATE INDEX ventas_abiertas_idx ON ventas (id) WHERE estado = 'abierta';

CREATE TABLE venta_items (
  id serial PRIMARY KEY,
  venta_id int NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('producto','lente')),
  producto_id int REFERENCES productos(id),
  expediente_id int REFERENCES expedientes(id),
  descripcion text NOT NULL,
  detalle jsonb,                                -- resumen del lente al momento de vender
  cantidad int NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  precio_unitario numeric(10,2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  CHECK ((tipo = 'producto' AND producto_id IS NOT NULL) OR (tipo = 'lente' AND expediente_id IS NOT NULL))
);
CREATE INDEX venta_items_venta_idx ON venta_items (venta_id);
CREATE INDEX venta_items_producto_idx ON venta_items (producto_id) WHERE producto_id IS NOT NULL;

CREATE TABLE pagos (
  id bigserial PRIMARY KEY,
  venta_id int NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  tipo_pago_id int REFERENCES tipos_pago(id),
  monto numeric(12,2) NOT NULL CHECK (monto > 0),
  es_adelanto boolean NOT NULL DEFAULT false,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  nota text,
  anulado boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pagos_venta_idx ON pagos (venta_id);

CREATE FUNCTION trg_recalcular_pagos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v int := COALESCE(NEW.venta_id, OLD.venta_id);
BEGIN
  UPDATE ventas SET
    pagado = (SELECT COALESCE(sum(monto), 0) FROM pagos WHERE venta_id = v AND NOT anulado),
    estado = CASE WHEN estado = 'anulada' THEN 'anulada'
                  WHEN (SELECT COALESCE(sum(monto), 0) FROM pagos WHERE venta_id = v AND NOT anulado) >= total THEN 'pagada'
                  ELSE 'abierta' END
  WHERE id = v;
  RETURN NULL;
END $$;
CREATE TRIGGER pagos_recalcular AFTER INSERT OR UPDATE OR DELETE ON pagos
  FOR EACH ROW EXECUTE FUNCTION trg_recalcular_pagos();

-- ───────────── Taller, entrega y garantía ─────────────
CREATE TABLE ordenes_lente (
  id serial PRIMARY KEY,
  venta_item_id int NOT NULL UNIQUE REFERENCES venta_items(id) ON DELETE CASCADE,
  expediente_id int NOT NULL REFERENCES expedientes(id),
  estado text NOT NULL DEFAULT 'taller' CHECK (estado IN ('taller','solicitado','en_proceso','terminado','entregado','cancelado')),
  fecha_estimada date,
  fecha_entrega date,
  entregado_por int REFERENCES usuarios(id) ON DELETE SET NULL,
  observaciones text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ordenes_estado_idx ON ordenes_lente (estado) WHERE estado NOT IN ('entregado','cancelado');

CREATE TABLE garantias (
  id serial PRIMARY KEY,
  orden_id int NOT NULL UNIQUE REFERENCES ordenes_lente(id) ON DELETE CASCADE,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','vencida','anulada')),
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reclamos_garantia (
  id serial PRIMARY KEY,
  garantia_id int NOT NULL REFERENCES garantias(id) ON DELETE CASCADE,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  motivo text NOT NULL,
  solucion text,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','en_proceso','resuelto','rechazado')),
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

-- ───────────── Citas ─────────────
-- Horario: lunes a viernes 9:00–18:00, sábado 9:00–15:00; turnos de 30 minutos.
CREATE TABLE citas (
  id serial PRIMARY KEY,
  cliente_id int NOT NULL REFERENCES clientes(id),
  beneficiario_nombre text,
  optometrista_id int NOT NULL REFERENCES usuarios(id),
  fecha date NOT NULL,
  hora time NOT NULL,
  motivo text NOT NULL DEFAULT 'Examen visual',
  estado text NOT NULL DEFAULT 'programada' CHECK (estado IN ('programada','confirmada','atendida','cancelada','no_asistio')),
  nota text,
  creado_por int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (extract(minute FROM hora) IN (0, 30) AND extract(second FROM hora) = 0),
  CHECK ((extract(isodow FROM fecha) BETWEEN 1 AND 5 AND hora >= '09:00' AND hora <= '17:30')
      OR (extract(isodow FROM fecha) = 6 AND hora >= '09:00' AND hora <= '14:30'))
);
CREATE UNIQUE INDEX citas_turno_uq ON citas (optometrista_id, fecha, hora) WHERE estado IN ('programada','confirmada','atendida');
CREATE INDEX citas_fecha_idx ON citas (fecha, hora);
CREATE INDEX citas_cliente_idx ON citas (cliente_id);

-- ───────────── Sitio público ─────────────
CREATE TABLE servicios (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  nombre text NOT NULL,
  resumen text NOT NULL,
  detalle text NOT NULL DEFAULT '',
  duracion_min int,
  orden int NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true
);
CREATE TABLE promociones (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  titulo text NOT NULL,
  resumen text NOT NULL,
  destacado text NOT NULL,
  condiciones text NOT NULL DEFAULT '',
  inicia_en date,
  termina_en date,
  activo boolean NOT NULL DEFAULT true
);
CREATE TABLE consultas_web (
  id serial PRIMARY KEY,
  nombre text NOT NULL,
  correo text,
  telefono text,
  asunto text NOT NULL,
  mensaje text NOT NULL,
  producto_id int REFERENCES productos(id) ON DELETE SET NULL,
  estado text NOT NULL DEFAULT 'nueva' CHECK (estado IN ('nueva','atendida','archivada')),
  creado_en timestamptz NOT NULL DEFAULT now()
);

-- Búsqueda por subcadena rápida si pg_trgm está disponible
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    CREATE INDEX clientes_busqueda_trgm ON clientes USING gin (busqueda gin_trgm_ops);
    CREATE INDEX productos_busqueda_trgm ON productos USING gin (busqueda gin_trgm_ops);
    CREATE INDEX expedientes_benef_trgm ON expedientes USING gin (beneficiario_busqueda gin_trgm_ops);
  END IF;
END $$;

-- Módulos que existían en el sistema anterior: categorías activables, catálogo web con imágenes,
-- perfil con avatar, recuperación de contraseña y costo en la venta para el reporte de utilidades.
ALTER TABLE categorias_producto ADD COLUMN activo boolean NOT NULL DEFAULT true;
ALTER TABLE usuarios ADD COLUMN avatar_url text;
ALTER TABLE venta_items ADD COLUMN costo_unitario numeric(10,2);

DROP TABLE promociones;
CREATE TABLE catalogo_web (
  id serial PRIMARY KEY,
  seccion text NOT NULL CHECK (seccion IN ('destacados','promociones','otros')),
  titulo text NOT NULL,
  descripcion text NOT NULL DEFAULT '',
  precio numeric(10,2) CHECK (precio >= 0),
  etiqueta text,                                -- texto en lugar de precio (p. ej. "2x1")
  imagen_url text,
  orden int NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalogo_web_seccion_idx ON catalogo_web (seccion, orden, id DESC) WHERE activo;

CREATE TABLE password_resets (
  id bigserial PRIMARY KEY,
  usuario_id int NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expira_en timestamptz NOT NULL,
  usado boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now()
);

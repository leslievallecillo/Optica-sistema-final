-- Cotizaciones guardadas: precios congelados al momento de emitirlas y vigentes hasta una fecha.
CREATE SEQUENCE cotizaciones_numero_seq;
CREATE TABLE cotizaciones (
  id serial PRIMARY KEY,
  numero text NOT NULL UNIQUE DEFAULT ('COT-' || lpad(nextval('cotizaciones_numero_seq')::text, 6, '0')),
  fecha date NOT NULL,
  valida_hasta date NOT NULL,
  cliente_id int REFERENCES clientes(id) ON DELETE SET NULL,
  cliente_nombre text NOT NULL,
  telefono text,
  items jsonb NOT NULL,
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  descuento_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (descuento_pct BETWEEN 0 AND 100),
  descuento numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  nota text,
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','convertida','anulada')),
  venta_id int REFERENCES ventas(id) ON DELETE SET NULL,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cotizaciones_fecha_idx ON cotizaciones (fecha DESC, id DESC);
CREATE TRIGGER auditar AFTER INSERT OR UPDATE OR DELETE ON cotizaciones FOR EACH ROW EXECUTE FUNCTION trg_auditar();

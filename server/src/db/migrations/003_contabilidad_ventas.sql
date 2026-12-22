-- Personas que pertenecen a una empresa, cobros con vuelto, anulación reversible y contabilidad.
ALTER TABLE clientes ADD COLUMN empresa_id int REFERENCES clientes(id) ON DELETE SET NULL;
ALTER TABLE clientes ADD CONSTRAINT clientes_empresa_chk CHECK (empresa_id IS NULL OR (tipo = 'natural' AND empresa_id <> id));
CREATE INDEX clientes_empresa_idx ON clientes (empresa_id) WHERE empresa_id IS NOT NULL;

ALTER TABLE pagos ADD COLUMN recibido numeric(12,2) CHECK (recibido IS NULL OR recibido >= monto);
ALTER TABLE pagos ADD COLUMN vuelto numeric(12,2) NOT NULL DEFAULT 0 CHECK (vuelto >= 0);

ALTER TABLE ventas ADD COLUMN anulada_en timestamptz;
ALTER TABLE ventas ADD COLUMN motivo_anulacion text;

CREATE TABLE gastos (
  id serial PRIMARY KEY,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  categoria text NOT NULL CHECK (categoria IN ('alquiler','servicios','salarios','transporte','publicidad','mantenimiento','impuestos','otros')),
  concepto text NOT NULL CHECK (length(concepto) BETWEEN 2 AND 160),
  monto numeric(12,2) NOT NULL CHECK (monto > 0),
  tipo_pago_id int REFERENCES tipos_pago(id),
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  anulado boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gastos_fecha_idx ON gastos (fecha DESC) WHERE NOT anulado;

INSERT INTO configuracion (clave, valor, descripcion) VALUES
  ('caja_inicial', '0', 'Dinero en caja y bancos al empezar a usar el sistema (para el balance)')
ON CONFLICT (clave) DO NOTHING;

-- Cuadre de caja: un cierre por día con lo que debía haber en efectivo y lo que se contó.
CREATE TABLE cierres_caja (
  id serial PRIMARY KEY,
  fecha date NOT NULL UNIQUE,
  fondo_inicial numeric(12,2) NOT NULL CHECK (fondo_inicial >= 0),
  cobros numeric(12,2) NOT NULL,             -- cobros en efectivo del día
  gastos numeric(12,2) NOT NULL,             -- gastos pagados en efectivo
  otras_entradas numeric(12,2) NOT NULL DEFAULT 0 CHECK (otras_entradas >= 0),
  otras_salidas numeric(12,2) NOT NULL DEFAULT 0 CHECK (otras_salidas >= 0),
  esperado numeric(12,2) NOT NULL,
  contado numeric(12,2) NOT NULL CHECK (contado >= 0),
  diferencia numeric(12,2) NOT NULL,         -- contado - esperado
  observaciones text,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER auditar AFTER INSERT OR UPDATE OR DELETE ON cierres_caja FOR EACH ROW EXECUTE FUNCTION trg_auditar();

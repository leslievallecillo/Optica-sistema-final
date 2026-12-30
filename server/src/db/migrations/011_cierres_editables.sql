-- Cierres de caja: incluyen las compras, se pueden editar y se anulan sin borrarse.
ALTER TABLE cierres_caja
  ADD COLUMN compras numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN ventas_alcance text NOT NULL DEFAULT 'dia' CHECK (ventas_alcance IN ('dia','todas')),
  ADD COLUMN compras_alcance text NOT NULL DEFAULT 'no' CHECK (compras_alcance IN ('dia','todas','no')),
  ADD COLUMN anulado boolean NOT NULL DEFAULT false;
ALTER TABLE cierres_caja DROP CONSTRAINT cierres_caja_fecha_key;
CREATE UNIQUE INDEX cierres_caja_fecha_uq ON cierres_caja (fecha) WHERE NOT anulado;

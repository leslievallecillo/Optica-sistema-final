-- Expedientes que se anularon junto con su cliente, para devolverlos al activarlo.
ALTER TABLE expedientes ADD COLUMN anulado_con_cliente boolean NOT NULL DEFAULT false;

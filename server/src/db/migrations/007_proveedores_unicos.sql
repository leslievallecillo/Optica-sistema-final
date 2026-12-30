-- Un proveedor activo no puede repetirse por nombre ni por RUC.
CREATE UNIQUE INDEX IF NOT EXISTS proveedores_nombre_uq ON proveedores (lower(nombre)) WHERE activo;
CREATE UNIQUE INDEX IF NOT EXISTS proveedores_ruc_uq ON proveedores (ruc) WHERE activo AND ruc IS NOT NULL AND ruc <> '';

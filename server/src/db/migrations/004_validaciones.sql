-- Datos de contacto únicos entre clientes activos: teléfono y correo (la cédula y el RUC ya lo eran).
CREATE UNIQUE INDEX IF NOT EXISTS clientes_telefono_uq ON clientes (telefono) WHERE activo AND telefono IS NOT NULL AND telefono <> '';
CREATE UNIQUE INDEX IF NOT EXISTS clientes_correo_uq ON clientes (lower(correo)) WHERE activo AND correo IS NOT NULL AND correo <> '';

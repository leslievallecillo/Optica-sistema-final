-- Sesiones más seguras: se registra la última actividad (para cerrar por inactividad)
-- y el motivo de cierre (salida, inactividad, otro dispositivo, vencida).
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS ultima_actividad timestamptz NOT NULL DEFAULT now();
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS motivo_cierre text;
-- Las sesiones que quedaron abiertas de antes se cierran.
UPDATE sesiones SET revocada = true, motivo_cierre = 'vencida' WHERE NOT revocada;

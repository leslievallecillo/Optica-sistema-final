-- Respuesta enviada a un mensaje del sitio web.
ALTER TABLE consultas_web ADD COLUMN IF NOT EXISTS respuesta text;
ALTER TABLE consultas_web ADD COLUMN IF NOT EXISTS respondido_en timestamptz;
ALTER TABLE consultas_web ADD COLUMN IF NOT EXISTS respondido_por int REFERENCES usuarios(id) ON DELETE SET NULL;

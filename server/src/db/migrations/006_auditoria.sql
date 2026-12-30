-- Auditoría real: la base registra sola cada alta, cambio y baja hecha desde el sistema, con los valores
-- anteriores y posteriores. El usuario y la IP llegan de la aplicación (set_config en la transacción).
-- Los registros no se pueden modificar ni borrar.
ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS antes jsonb;
ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS despues jsonb;
CREATE INDEX IF NOT EXISTS auditoria_usuario_idx ON auditoria (usuario_id, creado_en DESC);

CREATE FUNCTION trg_auditar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ip_actual text := nullif(current_setting('app.ip', true), '');
  quien int := nullif(current_setting('app.usuario', true), '')::int;
  -- Columnas internas o derivadas que no describen una acción de la persona.
  ignorar text[] := ARRAY['busqueda','beneficiario_busqueda','actualizado_en','ultimo_acceso','intentos_fallidos','bloqueado_hasta'];
  viejo jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  nuevo jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  a jsonb; d jsonb; k text; accion text;
BEGIN
  -- Sin IP no hay petición de una persona (semillas, migraciones). Los cambios que hacen otros triggers no se repiten.
  IF ip_actual IS NULL OR pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  IF TG_OP = 'INSERT' THEN
    accion := 'crear'; d := nuevo - ignorar - 'password_hash';
  ELSIF TG_OP = 'DELETE' THEN
    accion := 'eliminar'; a := viejo - ignorar - 'password_hash';
  ELSE
    a := '{}'; d := '{}';
    FOR k IN SELECT jsonb_object_keys(nuevo) LOOP
      IF k <> ALL (ignorar) AND (viejo -> k) IS DISTINCT FROM (nuevo -> k) THEN
        IF k = 'password_hash' THEN d := d || '{"contraseña":"cambiada"}';
        ELSE a := a || jsonb_build_object(k, viejo -> k); d := d || jsonb_build_object(k, nuevo -> k);
        END IF;
      END IF;
    END LOOP;
    IF d = '{}' THEN RETURN NULL; END IF;
    accion := CASE
      WHEN d ->> 'activo' = 'false' THEN 'desactivar'
      WHEN d ->> 'activo' = 'true' THEN 'activar'
      WHEN d ->> 'anulado' = 'true' OR d ->> 'estado' IN ('anulado','anulada','cancelado','cancelada') THEN 'anular'
      WHEN a ->> 'estado' = 'anulada' THEN 'reactivar'
      ELSE 'editar' END;
  END IF;
  INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, antes, despues, ip)
  VALUES (quien, accion, TG_TABLE_NAME, COALESCE(nuevo, viejo) ->> (CASE WHEN TG_TABLE_NAME = 'configuracion' THEN 'clave' ELSE 'id' END), a, d, ip_actual);
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['usuarios','clientes','expedientes','citas','ventas','pagos','compras','gastos','productos','movimientos_inventario',
    'proveedores','categorias_producto','tipos_pago','tipos_documento','catalogo_web','configuracion','consultas_web','ordenes_lente','garantias','reclamos_garantia']
  LOOP
    EXECUTE format('CREATE TRIGGER auditar AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION trg_auditar()', t);
  END LOOP;
END $$;

-- Solo se puede agregar. Única excepción: el borrado de un usuario deja el registro sin autor (clave foránea).
CREATE FUNCTION trg_auditoria_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND NEW.usuario_id IS NULL
     AND (to_jsonb(NEW) - 'usuario_id') = (to_jsonb(OLD) - 'usuario_id') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Los registros de auditoría no se pueden modificar ni eliminar' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER auditoria_inmutable BEFORE UPDATE OR DELETE ON auditoria FOR EACH ROW EXECUTE FUNCTION trg_auditoria_inmutable();

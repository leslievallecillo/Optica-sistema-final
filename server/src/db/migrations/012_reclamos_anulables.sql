-- Un reclamo registrado por error se puede anular y volver a activar.
ALTER TABLE reclamos_garantia ADD COLUMN anulado boolean NOT NULL DEFAULT false;

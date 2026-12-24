-- Migracion: a que sueldo le toca cada pago recurrente
-- Fecha: 2026-12-24. Aditiva: no toca datos existentes.
--
-- con_siguiente_sueldo: el pago vence antes de cobrar pero se paga con el sueldo
--                       que llega (la renta vence el 29 y se cobra el 30).
-- inicia_el:            antes de esta fecha el pago no se espera. No se reutiliza
--                       pospuesto_hasta porque ese solo calla el recordatorio:
--                       un pago pospuesto se sigue debiendo.

ALTER TABLE pagos_recurrentes ADD COLUMN IF NOT EXISTS con_siguiente_sueldo boolean NOT NULL DEFAULT false;
ALTER TABLE pagos_recurrentes ADD COLUMN IF NOT EXISTS inicia_el date;

-- Lo que dice el ultimo estado de cuenta. Para el pago que vence en estado_vence
-- manda este monto; los demas se siguen estimando con MSI + compras del corte.
ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS estado_monto numeric;
ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS estado_vence date;

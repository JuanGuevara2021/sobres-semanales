-- Migracion: ingresos (dinero que ENTRA fuera del sueldo)
-- Fecha: 2026-12-19
--
-- Por que: la Quincena solo sabia de salidas. Cuando a Juan le cayo el
-- aguinaldo, le presto su hermana o le reembolsaron una comida, el numero de
-- "te queda" mentia: mostraba el sueldo menos los gastos, ignorando que habia
-- entrado dinero. Esta tabla lo arregla.
--
-- tipo: 'extra' (aguinaldo, bono, venta), 'prestamo' (te prestaron),
--       'reembolso' (te pagan algo que adelantaste).

CREATE TABLE IF NOT EXISTS ingresos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cuenta_id   uuid NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  usuario_id  uuid,
  fecha       date NOT NULL,
  monto       numeric NOT NULL CHECK (monto > 0),
  concepto    text NOT NULL,
  tipo        text NOT NULL DEFAULT 'extra'
              CHECK (tipo IN ('extra', 'prestamo', 'reembolso')),
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ingresos_cuenta_fecha_idx ON ingresos (cuenta_id, fecha DESC);

ALTER TABLE ingresos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ingresos de mi cuenta select" ON ingresos;
CREATE POLICY "ingresos de mi cuenta select" ON ingresos
  FOR SELECT USING (cuenta_id = cuenta_id_del_usuario());

DROP POLICY IF EXISTS "ingresos de mi cuenta insert" ON ingresos;
CREATE POLICY "ingresos de mi cuenta insert" ON ingresos
  FOR INSERT WITH CHECK (cuenta_id = cuenta_id_del_usuario());

DROP POLICY IF EXISTS "ingresos de mi cuenta update" ON ingresos;
CREATE POLICY "ingresos de mi cuenta update" ON ingresos
  FOR UPDATE USING (cuenta_id = cuenta_id_del_usuario());

DROP POLICY IF EXISTS "ingresos de mi cuenta delete" ON ingresos;
CREATE POLICY "ingresos de mi cuenta delete" ON ingresos
  FOR DELETE USING (cuenta_id = cuenta_id_del_usuario());

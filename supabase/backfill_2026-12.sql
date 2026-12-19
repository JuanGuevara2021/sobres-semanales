-- ============================================================================
-- Captura masiva de gastos faltantes — generado 2026-12-19
--
-- Fuente: cruce contra los estados de cuenta de Amex, BBVA Vive, Mercado Pago
--         y Stori. Cubre del 29-oct-2026 al 12-dic-2026.
--
-- CORRE ESTO UNA SOLA VEZ. Si lo corres dos veces, duplicas los gastos.
--
-- Solo incluye los movimientos que pude clasificar con confianza. Los comercios
-- que no reconoci (LACASADECHAR, PATRIOTISMO, QIUBO, JUANARNULFOBAL, SEGPAY,
-- y las compras de Amazon) quedaron FUERA a proposito: hay que identificarlos
-- antes de meterlos.
-- ============================================================================

-- PASO 0 — verifica que los nombres de tus tarjetas coincidan con los patrones
-- de abajo. Si alguno sale NULL, avisame y ajusto el patron.
SELECT nombre FROM tarjetas WHERE activo ORDER BY nombre;

BEGIN;

WITH cta AS (
  SELECT p.cuenta_id, p.user_id
  FROM perfiles p
  JOIN auth.users u ON u.id = p.user_id
  WHERE u.email = 'juan-baltazar1997@ciencias.unam.mx'
  LIMIT 1
)
INSERT INTO gastos (cuenta_id, usuario_id, sobre_id, fecha, monto, medio_pago, tarjeta_id, categoria, nota)
SELECT
  cta.cuenta_id,
  cta.user_id,
  (SELECT s.id FROM sobres s WHERE s.cuenta_id = cta.cuenta_id AND s.nombre = v.sobre AND s.activo),
  v.fecha::date,
  v.monto::numeric,
  v.medio,
  (SELECT t.id FROM tarjetas t WHERE t.cuenta_id = cta.cuenta_id AND t.nombre ILIKE v.tarjeta AND t.activo LIMIT 1),
  v.categoria,
  v.nota
FROM cta, (VALUES

  -- ---------- PAGOS DE TARJETA (lo mas importante: dinero que si salio) -----
  ('2026-11-14',  NULL,              200.00, 'debito', '%stori%',  'tarjetas', 'Pago Stori'),
  ('2026-11-17',  NULL,            14517.80, 'debito', '%stori%',  'tarjetas', 'Pago Stori'),
  ('2026-11-17',  NULL,             3357.27, 'debito', '%mercado%','tarjetas', 'Pago Mercado Pago'),
  ('2026-11-15',  NULL,             3641.00, 'debito', '%vive%',   'tarjetas', 'Pago BBVA Vive'),
  ('2026-12-02',  NULL,            15636.12, 'debito', '%vive%',   'tarjetas', 'Pago BBVA Vive'),

  -- ---------- STORI: suscripciones ----------------------------------------
  ('2026-11-17', 'Suscripciones',    239.00, 'credito', '%stori%', 'suscripciones', 'HBO Max'),
  ('2026-11-22', 'Suscripciones',    199.00, 'credito', '%stori%', 'suscripciones', 'Disney Plus'),
  ('2026-11-27', 'Suscripciones',    269.00, 'credito', '%stori%', 'suscripciones', 'Netflix'),
  ('2026-11-26', 'Suscripciones',   1879.00, 'credito', '%stori%', 'diversion',     'PlayStation'),

  -- ---------- STORI: servicios --------------------------------------------
  ('2026-11-26', 'Servicios',        455.99, 'credito', '%stori%', 'casa', 'Totalplay (segundo recibo)'),
  ('2026-11-02', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-04', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-06', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-07', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-09', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-10', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-15', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-18', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-19', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-20', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-23', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-25', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),
  ('2026-11-27', 'Servicios',         10.00, 'credito', '%stori%', 'casa', 'Recarga Movistar'),

  -- ---------- STORI: despensa, transporte, salud --------------------------
  ('2026-11-19', 'Despensa',         610.48, 'credito', '%stori%', 'casa',       'Tienda UNAM'),
  ('2026-11-23', 'Despensa',         145.00, 'credito', '%stori%', 'casa',       'Walmart Jimenez Cantu'),
  ('2026-11-24', 'Despensa',         245.00, 'credito', '%stori%', 'casa',       'Walmart Jimenez Cantu'),
  ('2026-11-18', 'Transporte',        40.80, 'credito', '%stori%', 'transporte', 'DiDi'),
  ('2026-11-23', 'Transporte',       550.54, 'credito', '%stori%', 'transporte', 'Uber'),
  ('2026-11-27', 'Salud',             82.00, 'credito', '%stori%', 'salud',      'Farmacias Similares'),

  -- ---------- MERCADO PAGO -------------------------------------------------
  ('2026-11-14', 'Transporte',        50.00, 'credito', '%mercado%', 'transporte',    'Tarjeta movilidad'),
  ('2026-11-25', 'Transporte',        80.00, 'credito', '%mercado%', 'transporte',    'Tarjeta movilidad'),
  ('2026-11-17', 'Suscripciones',    371.00, 'credito', '%mercado%', 'suscripciones', 'Anthropic Claude (US$20)'),
  ('2026-11-17', 'Suscripciones',    349.00, 'credito', '%mercado%', 'suscripciones', 'Anthropic Claude'),

  -- ---------- BBVA VIVE ----------------------------------------------------
  ('2026-11-13', 'Transporte',         5.00, 'credito', '%vive%', 'transporte',  'Metrobus'),
  ('2026-11-13', 'Transporte',         5.00, 'credito', '%vive%', 'transporte',  'Metrobus'),
  ('2026-11-14', 'Transporte',         5.00, 'credito', '%vive%', 'transporte',  'Metrobus'),
  ('2026-11-14', 'Transporte',         5.00, 'credito', '%vive%', 'transporte',  'Metrobus'),
  ('2026-11-13', 'Comida fuera',     400.00, 'credito', '%vive%', 'comida_fuera','Fast food Pepsicenter'),
  ('2026-11-13', 'Comida fuera',     200.00, 'credito', '%vive%', 'comida_fuera','Fast food Pepsicenter'),
  ('2026-11-15', 'Despensa',         214.41, 'credito', '%vive%', 'casa',        'Walmart Jimenez Cantu'),
  -- Promoda va FUERA DE SOBRES: es una compra grande e irregular, igual que la
  -- renta o los pagos de tarjeta. Si la metes a "Ropa y caprichos" (300/sem) el
  -- sobre queda en -8,500 y el Ahorro paga el rescate completo al cerrar.
  ('2026-11-15',  NULL,             8813.00, 'credito', '%vive%', 'ropa',        'Promoda Portal Tultitlan (pago diferido)'),

  -- ---------- AMEX ---------------------------------------------------------
  ('2026-11-07', 'Comida fuera',     225.00, 'credito', '%amex%', 'comida_fuera',  'Antojitos Iztapalapa'),
  ('2026-11-27', 'Comida fuera',     381.70, 'credito', '%amex%', 'comida_fuera',  'Maison Kayser Perisur'),
  ('2026-11-13', 'Transporte',         5.00, 'credito', '%amex%', 'transporte',    'Metrobus'),
  ('2026-11-11', 'Suscripciones',     69.00, 'credito', '%amex%', 'suscripciones', 'Google Play'),
  ('2026-11-12', 'Suscripciones',    139.69, 'credito', '%amex%', 'suscripciones', 'Google Play'),
  ('2026-12-05', 'Suscripciones',    119.00, 'credito', '%amex%', 'suscripciones', 'Google Play'),
  ('2026-11-13', 'Salidas',          429.00, 'credito', '%amex%', 'diversion',     'Lunario (concierto)')

) AS v(fecha, sobre, monto, medio, tarjeta, categoria, nota);

-- ---------- CORRECCIONES de gastos ya registrados --------------------------
-- El pago de Amex fue de 2,942.00, no de 2,107.00 (estado de cuenta, 23-nov).
UPDATE gastos SET monto = 2942.00
WHERE fecha = '2026-11-25' AND monto = 2107 AND nota ILIKE '%amex%';

COMMIT;

-- ---------- VERIFICACION (corre esto despues del COMMIT) -------------------
-- Deben salir 48 filas nuevas y ningun tarjeta_id en NULL para los credito.
-- SELECT fecha, monto, medio_pago, categoria, nota, tarjeta_id
-- FROM gastos WHERE creado_en > now() - interval '10 minutes' ORDER BY fecha;

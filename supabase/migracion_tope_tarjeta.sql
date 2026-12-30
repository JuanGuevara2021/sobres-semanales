-- Migracion: tope de uso por tarjeta
-- Fecha: 2026-12-30. Aditiva: no toca datos existentes.
--
-- tope_uso: cuanto se quiere gastar como maximo en cada periodo en que conviene
--           esta tarjeta. NULL = la app no la sugiere.

ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS tope_uso numeric CHECK (tope_uso > 0);

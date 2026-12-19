-- RLS para plantillas_sobres (catalogo de solo lectura del onboarding).
-- Antes: sin RLS y con permisos de escritura para anon/authenticated, o sea que
-- cualquiera con la publishable key (que viaja dentro del APK) podia borrar o
-- alterar las plantillas y romper el onboarding de todos los usuarios nuevos.
-- Despues: cualquiera puede leerlas; escribir solo desde el SQL editor / service_role.

ALTER TABLE plantillas_sobres ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plantillas lectura publica" ON plantillas_sobres;
CREATE POLICY "plantillas lectura publica" ON plantillas_sobres
  FOR SELECT USING (true);

-- Defensa en profundidad: sin RLS que las cubra, estas escrituras ya no existen.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON plantillas_sobres FROM anon, authenticated;

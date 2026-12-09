-- Ejecutar DESPUÉS de SQL 09. Solo metadatos: no lee ni modifica inventario.
SELECT jsonb_build_object(
 'guardar_instalado',to_regprocedure('public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text)') IS NOT NULL,
 'importar_instalado',to_regprocedure('public.hipercell_importar_pantallas(uuid,jsonb,text)') IS NOT NULL,
 'consulta_publica_instalada',to_regprocedure('public.hipercell_fichas_publicas()') IS NOT NULL,
 'rls_fichas',coalesce((SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.hipercell_fichas')),false),
 'rls_importaciones',coalesce((SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.hipercell_importaciones')),false),
 'fichas_sin_lectura_anonima',CASE WHEN to_regclass('public.hipercell_fichas') IS NULL THEN false ELSE NOT has_table_privilege('anon','public.hipercell_fichas','SELECT') END,
 'fichas_sin_escritura_directa',CASE WHEN to_regclass('public.hipercell_fichas') IS NULL THEN false ELSE NOT (has_table_privilege('authenticated','public.hipercell_fichas','INSERT') OR has_table_privilege('authenticated','public.hipercell_fichas','UPDATE') OR has_table_privilege('authenticated','public.hipercell_fichas','DELETE')) END,
 'importaciones_privadas',CASE WHEN to_regclass('public.hipercell_importaciones') IS NULL THEN false ELSE NOT (has_table_privilege('anon','public.hipercell_importaciones','SELECT') OR has_table_privilege('authenticated','public.hipercell_importaciones','SELECT')) END,
 'guardar_solo_autenticados',CASE WHEN to_regprocedure('public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text)') IS NULL THEN false ELSE has_function_privilege('authenticated','public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text)','EXECUTE') AND NOT has_function_privilege('anon','public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text)','EXECUTE') END,
 'importar_solo_autenticados',CASE WHEN to_regprocedure('public.hipercell_importar_pantallas(uuid,jsonb,text)') IS NULL THEN false ELSE has_function_privilege('authenticated','public.hipercell_importar_pantallas(uuid,jsonb,text)','EXECUTE') AND NOT has_function_privilege('anon','public.hipercell_importar_pantallas(uuid,jsonb,text)','EXECUTE') END,
 'consulta_publica_accesible',CASE WHEN to_regprocedure('public.hipercell_fichas_publicas()') IS NULL THEN false ELSE has_function_privilege('anon','public.hipercell_fichas_publicas()','EXECUTE') END,
 'indice_referencias',to_regclass('public.hipercell_referencia_variante_unica') IS NOT NULL,
 'proteccion_traslado',EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.catalogo_productos') AND tgname='hipercell_ficha_no_mover' AND tgenabled<>'D')
) AS verificacion_compatibilidades;

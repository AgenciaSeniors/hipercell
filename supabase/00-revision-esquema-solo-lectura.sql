-- SOLO LECTURA: describe estructura y permisos, sin leer productos ni usuarios.
-- No crea, altera ni borra objetos. No aplica la migración 09.
SELECT jsonb_build_object(
 'revision','Hipercell · estructura · 2026-12-08',
 'columnas',(
  SELECT jsonb_agg(jsonb_build_object('tabla',c.relname,'columna',a.attname,'tipo',pg_catalog.format_type(a.atttypid,a.atttypmod),'obligatoria',a.attnotnull) ORDER BY c.relname,a.attnum)
  FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('catalogo_productos','catalogo_categorias','catalogo_negocios','catalogo_usuarios_negocio')
  AND a.attnum>0 AND NOT a.attisdropped AND a.attname IN ('id','user_id','negocio_id','categoria_id','nombre','descripcion','precio','stock','estado','destacado','activo','imagen_url','imagenes_url','hipercell_eliminado_en','monedas','rol')
 ),
 'restricciones',(
  SELECT jsonb_agg(jsonb_build_object('tabla',c.relname,'nombre',con.conname,'definicion',pg_get_constraintdef(con.oid)) ORDER BY c.relname,con.conname)
  FROM pg_catalog.pg_constraint con JOIN pg_catalog.pg_class c ON c.oid=con.conrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('catalogo_productos','catalogo_categorias','catalogo_usuarios_negocio')
 ),
 'rls',(
  SELECT jsonb_agg(jsonb_build_object('tabla',c.relname,'habilitada',c.relrowsecurity) ORDER BY c.relname)
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('catalogo_productos','catalogo_categorias','catalogo_negocios','catalogo_usuarios_negocio')
 ),
 'politicas',(
  SELECT jsonb_agg(jsonb_build_object('tabla',tablename,'nombre',policyname,'operacion',cmd,'roles',roles) ORDER BY tablename,policyname)
  FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename IN ('catalogo_productos','catalogo_categorias','catalogo_negocios','catalogo_usuarios_negocio')
 ),
 'fotos_sql04',to_regprocedure('public.hipercell_fotos_validas(jsonb,text)') IS NOT NULL,
 'sql09_instalado',to_regprocedure('public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text)') IS NOT NULL
) AS revision_esquema;

-- BORRADOR DE DESARROLLO. NO EJECUTADO EN EL SUPABASE COMPARTIDO.
-- Requiere las tablas catalogo_* y las migraciones 04, 07 y 08 existentes.
BEGIN;
-- Fallar antes de crear objetos si los tipos no coinciden con el esquema revisado.
DO $$
DECLARE esperado record; actual text;
BEGIN
 FOR esperado IN SELECT * FROM (VALUES
  ('catalogo_productos','id','bigint'),('catalogo_productos','negocio_id','uuid'),
  ('catalogo_productos','precio','numeric(12,2)'),('catalogo_productos','stock','integer'),
  ('catalogo_productos','imagenes_url','jsonb'),('catalogo_productos','hipercell_eliminado_en','timestamp with time zone'),
  ('catalogo_negocios','id','uuid'),('catalogo_negocios','monedas','jsonb')
 ) AS t(tabla,columna,tipo) LOOP
  SELECT pg_catalog.format_type(a.atttypid,a.atttypmod) INTO actual FROM pg_catalog.pg_attribute a
  JOIN pg_catalog.pg_class c ON c.oid=a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname=esperado.tabla AND a.attname=esperado.columna AND NOT a.attisdropped;
  IF actual IS DISTINCT FROM esperado.tipo THEN
   RAISE EXCEPTION 'Esquema sin revisar: %.% es %, se esperaba %. No se ha aplicado SQL 09.',esperado.tabla,esperado.columna,coalesce(actual,'ausente'),esperado.tipo;
  END IF;
 END LOOP;
 IF to_regprocedure('public.hipercell_fotos_validas(jsonb,text)') IS NULL THEN RAISE EXCEPTION 'Falta SQL 04: hipercell_fotos_validas.'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.hipercell_fichas (
 producto_id bigint PRIMARY KEY REFERENCES public.catalogo_productos(id) ON DELETE CASCADE,
 negocio_id uuid NOT NULL DEFAULT '46a2d035-836b-472c-9f1f-adcde294a923',
 referencia text NOT NULL CHECK(length(btrim(referencia)) BETWEEN 1 AND 80),
 variante text NOT NULL DEFAULT '' CHECK(length(variante)<=160),
 modelos jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(modelos)='array' AND jsonb_array_length(modelos)<=100),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 CHECK(negocio_id='46a2d035-836b-472c-9f1f-adcde294a923')
);
CREATE UNIQUE INDEX IF NOT EXISTS hipercell_referencia_variante_unica
 ON public.hipercell_fichas(negocio_id,lower(btrim(referencia)),lower(btrim(variante)));
CREATE TABLE IF NOT EXISTS public.hipercell_importaciones (
 solicitud uuid PRIMARY KEY,
 negocio_id uuid NOT NULL CHECK(negocio_id='46a2d035-836b-472c-9f1f-adcde294a923'),
 usuario_id uuid NOT NULL,
 entrada jsonb NOT NULL,
 resultado jsonb,
 creado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hipercell_fichas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hipercell_importaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hipercell_fichas,public.hipercell_importaciones FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.hipercell_fichas TO authenticated;
DROP POLICY IF EXISTS hipercell_lee_ficha ON public.hipercell_fichas;
CREATE POLICY hipercell_lee_ficha ON public.hipercell_fichas FOR SELECT TO authenticated USING (
 negocio_id='46a2d035-836b-472c-9f1f-adcde294a923'
 AND EXISTS(SELECT 1 FROM public.catalogo_usuarios_negocio u WHERE u.user_id=auth.uid() AND u.negocio_id=hipercell_fichas.negocio_id)
 AND EXISTS(SELECT 1 FROM public.catalogo_productos p WHERE p.id=producto_id AND p.negocio_id=hipercell_fichas.negocio_id)
);

CREATE OR REPLACE FUNCTION public.hipercell_ficha_no_mover()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.negocio_id='46a2d035-836b-472c-9f1f-adcde294a923' AND NEW.negocio_id IS DISTINCT FROM OLD.negocio_id
 AND EXISTS(SELECT 1 FROM public.hipercell_fichas f WHERE f.producto_id=OLD.id) THEN
  RAISE EXCEPTION 'Una pieza con referencia de Hipercell no se puede mover de negocio.';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hipercell_ficha_no_mover ON public.catalogo_productos;
CREATE TRIGGER hipercell_ficha_no_mover BEFORE UPDATE OF negocio_id ON public.catalogo_productos
 FOR EACH ROW EXECUTE FUNCTION public.hipercell_ficha_no_mover();

CREATE OR REPLACE FUNCTION public.hipercell_guardar_pantalla(p_valores jsonb,p_original jsonb,p_ficha jsonb,p_revision integer,p_moneda text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 biz constant uuid:='46a2d035-836b-472c-9f1f-adcde294a923';
 prod public.catalogo_productos%ROWTYPE; ficha public.hipercell_fichas%ROWTYPE;
 m jsonb; confirmado_anterior jsonb; modelos jsonb:='[]'; nombres text[]:=ARRAY[]::text[]; k text; revision_actual integer;
 ref text; variante text; nombre text; fuente text; moneda text;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.catalogo_usuarios_negocio u WHERE u.user_id=auth.uid() AND u.negocio_id=biz) THEN RAISE EXCEPTION 'Acceso denegado a Hipercell.' USING ERRCODE='42501'; END IF;
 SELECT CASE WHEN jsonb_typeof(n.monedas)='string' THEN (n.monedas#>>'{}')::jsonb->>'base' ELSE n.monedas->>'base' END INTO moneda FROM public.catalogo_negocios n WHERE n.id=biz FOR SHARE;
 IF p_moneda IS DISTINCT FROM moneda THEN RAISE EXCEPTION 'La moneda cambió; actualiza los datos.'; END IF;
 IF jsonb_typeof(p_valores) IS DISTINCT FROM 'object' OR jsonb_typeof(p_ficha) IS DISTINCT FROM 'object' OR p_revision IS NULL OR p_revision<0 THEN RAISE EXCEPTION 'Entrada inválida.'; END IF;
 IF (p_valores->>'negocio_id')::uuid IS DISTINCT FROM biz THEN RAISE EXCEPTION 'Negocio inválido.'; END IF;
 IF jsonb_typeof(p_valores->'nombre') IS DISTINCT FROM 'string' OR jsonb_typeof(p_valores->'descripcion') IS DISTINCT FROM 'string' OR length(btrim(coalesce(p_valores->>'nombre',''))) NOT BETWEEN 1 AND 160
 OR jsonb_typeof(p_valores->'precio') IS DISTINCT FROM 'number' OR (p_valores->>'precio')::numeric<0
 OR (p_valores->>'precio')::numeric>9999999999.99 OR round((p_valores->>'precio')::numeric,2)<>(p_valores->>'precio')::numeric
 OR (p_valores->>'estado') NOT IN ('disponible','agotado') OR p_valores->>'estado' IS NULL
 OR jsonb_typeof(p_valores->'activo') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_valores->'destacado') IS DISTINCT FROM 'boolean'
 OR length(coalesce(p_valores->>'descripcion',''))>6000 THEN RAISE EXCEPTION 'Producto inválido.'; END IF;
 IF p_valores->>'stock' IS NOT NULL AND ((p_valores->>'stock') !~ '^\d+$' OR (p_valores->>'stock')::numeric>2147483647) THEN RAISE EXCEPTION 'Stock inválido.'; END IF;
 IF NOT public.hipercell_fotos_validas(p_valores->'imagenes_url',p_valores->>'imagen_url') THEN RAISE EXCEPTION 'Fotos inválidas: máximo tres.'; END IF;
 IF p_valores->>'categoria_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.catalogo_categorias c WHERE c.id=(p_valores->>'categoria_id')::bigint AND c.negocio_id=biz) THEN RAISE EXCEPTION 'Categoría ajena.'; END IF;
 IF p_original IS NOT NULL AND p_original<>'null'::jsonb THEN
  IF jsonb_typeof(p_original)<>'object' OR NOT p_original ?& ARRAY['id','negocio_id','categoria_id','nombre','descripcion','precio','stock','estado','destacado','activo','imagen_url','imagenes_url','hipercell_eliminado_en'] THEN RAISE EXCEPTION 'Falta la versión original del producto.'; END IF;
  SELECT * INTO prod FROM public.catalogo_productos p WHERE p.id=(p_original->>'id')::bigint AND p.negocio_id=biz FOR UPDATE;
  IF NOT FOUND OR prod.hipercell_eliminado_en IS NOT NULL THEN RAISE EXCEPTION 'Producto ajeno, inexistente o en papelera.'; END IF;
  FOREACH k IN ARRAY ARRAY['id','negocio_id','categoria_id','nombre','descripcion','precio','stock','estado','destacado','activo','imagen_url','imagenes_url','hipercell_eliminado_en'] LOOP
   IF to_jsonb(prod)->k IS DISTINCT FROM p_original->k THEN RAISE EXCEPTION 'El producto cambió en otra sesión; actualiza los datos.'; END IF;
  END LOOP;
  SELECT * INTO ficha FROM public.hipercell_fichas f WHERE f.producto_id=prod.id FOR UPDATE;
  revision_actual:=coalesce(ficha.revision,0);
 ELSE
  revision_actual:=0;
 END IF;
 IF p_revision<>revision_actual THEN RAISE EXCEPTION 'La ficha cambió en otra sesión; actualiza los datos.'; END IF;
 ref:=btrim(p_ficha->>'referencia'); variante:=btrim(coalesce(p_ficha->>'variante',''));
 IF jsonb_typeof(p_ficha->'referencia') IS DISTINCT FROM 'string' OR jsonb_typeof(p_ficha->'variante') IS DISTINCT FROM 'string' OR ref IS NULL OR length(ref) NOT BETWEEN 1 AND 80 OR length(variante)>160
 OR jsonb_typeof(p_ficha->'modelos') IS DISTINCT FROM 'array' OR jsonb_array_length(p_ficha->'modelos')>100 THEN RAISE EXCEPTION 'Referencia o modelos inválidos.'; END IF;
 FOR m IN SELECT value FROM jsonb_array_elements(p_ficha->'modelos') LOOP
  nombre:=btrim(m->>'nombre'); fuente:=btrim(coalesce(m->>'fuente',''));
  IF jsonb_typeof(m->'nombre') IS DISTINCT FROM 'string' OR jsonb_typeof(m->'fuente') IS DISTINCT FROM 'string' OR nombre IS NULL OR length(nombre) NOT BETWEEN 1 AND 100 OR lower(nombre)=ANY(nombres)
  OR m->>'estado' IS NULL OR m->>'estado' NOT IN ('pendiente','confirmado') OR length(fuente)>500
  OR (m->>'estado'='confirmado' AND length(fuente)<3) THEN RAISE EXCEPTION 'Modelo o confirmación inválida.'; END IF;
  nombres:=array_append(nombres,lower(nombre));
  confirmado_anterior:=NULL;
  IF m->>'estado'='confirmado' AND ficha.referencia IS NOT DISTINCT FROM ref AND ficha.variante IS NOT DISTINCT FROM variante THEN
   SELECT old INTO confirmado_anterior FROM jsonb_array_elements(ficha.modelos) old WHERE old->>'estado'='confirmado'
   AND old->>'nombre'=nombre AND old->>'fuente'=fuente AND old->>'verificado_por' IS NOT NULL;
  END IF;
  modelos:=modelos||jsonb_build_array(coalesce(confirmado_anterior,jsonb_build_object('nombre',nombre,'estado',m->>'estado','fuente',fuente,
   'verificado_por',CASE WHEN m->>'estado'='confirmado' THEN auth.uid() ELSE NULL END,
   'verificado_en',CASE WHEN m->>'estado'='confirmado' THEN now() ELSE NULL END)));
 END LOOP;
 IF prod.id IS NULL THEN
  INSERT INTO public.catalogo_productos(negocio_id,categoria_id,nombre,descripcion,precio,stock,estado,destacado,activo,imagen_url,imagenes_url)
  VALUES(biz,(p_valores->>'categoria_id')::bigint,btrim(p_valores->>'nombre'),coalesce(p_valores->>'descripcion',''),(p_valores->>'precio')::numeric,(p_valores->>'stock')::bigint,p_valores->>'estado',(p_valores->>'destacado')::boolean,(p_valores->>'activo')::boolean,p_valores->>'imagen_url',p_valores->'imagenes_url') RETURNING * INTO prod;
 ELSE
  UPDATE public.catalogo_productos SET categoria_id=(p_valores->>'categoria_id')::bigint,nombre=btrim(p_valores->>'nombre'),descripcion=coalesce(p_valores->>'descripcion',''),precio=(p_valores->>'precio')::numeric,stock=(p_valores->>'stock')::bigint,estado=p_valores->>'estado',destacado=(p_valores->>'destacado')::boolean,activo=(p_valores->>'activo')::boolean,imagen_url=p_valores->>'imagen_url',imagenes_url=p_valores->'imagenes_url'
  WHERE id=prod.id AND negocio_id=biz RETURNING * INTO prod;
 END IF;
 INSERT INTO public.hipercell_fichas(producto_id,negocio_id,referencia,variante,modelos,revision)
 VALUES(prod.id,biz,ref,variante,modelos,revision_actual+1)
 ON CONFLICT(producto_id) DO UPDATE SET referencia=excluded.referencia,variante=excluded.variante,modelos=excluded.modelos,revision=excluded.revision;
 RETURN to_jsonb(prod)||jsonb_build_object('compatibilidad',jsonb_build_object('referencia',ref,'variante',variante,'modelos',modelos),'compat_revision',revision_actual+1);
END $$;
REVOKE ALL ON FUNCTION public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hipercell_guardar_pantalla(jsonb,jsonb,jsonb,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.hipercell_fichas_publicas()
RETURNS TABLE(producto_id bigint,referencia text,variante text,modelos jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT f.producto_id,f.referencia,f.variante,
 coalesce((SELECT jsonb_agg(m->>'nombre') FROM jsonb_array_elements(f.modelos) m WHERE m->>'estado'='confirmado'),'[]'::jsonb)
 FROM public.hipercell_fichas f JOIN public.catalogo_productos p ON p.id=f.producto_id AND p.negocio_id=f.negocio_id
 WHERE f.negocio_id='46a2d035-836b-472c-9f1f-adcde294a923' AND p.activo IS TRUE AND p.hipercell_eliminado_en IS NULL
 AND (p.categoria_id IS NULL OR EXISTS(SELECT 1 FROM public.catalogo_categorias c WHERE c.id=p.categoria_id AND c.negocio_id=p.negocio_id AND c.activo IS TRUE));
$$;
REVOKE ALL ON FUNCTION public.hipercell_fichas_publicas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hipercell_fichas_publicas() TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.hipercell_importar_pantallas(p_solicitud uuid,p_filas jsonb,p_moneda text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE biz constant uuid:='46a2d035-836b-472c-9f1f-adcde294a923'; entrada jsonb; previo public.hipercell_importaciones%ROWTYPE; fila jsonb; v_resultado jsonb:='[]'; ficha jsonb; m jsonb; anterior jsonb; modelos jsonb; claves text[]:=ARRAY[]::text[]; clave text; guardado jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.catalogo_usuarios_negocio u WHERE u.user_id=auth.uid() AND u.negocio_id=biz) THEN RAISE EXCEPTION 'Acceso denegado a Hipercell.' USING ERRCODE='42501'; END IF;
 IF p_solicitud IS NULL OR jsonb_typeof(p_filas) IS DISTINCT FROM 'array' OR jsonb_array_length(p_filas) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Lote inválido.'; END IF;
 entrada:=jsonb_build_object('filas',p_filas,'moneda',p_moneda);
 INSERT INTO public.hipercell_importaciones(solicitud,negocio_id,usuario_id,entrada) VALUES(p_solicitud,biz,auth.uid(),entrada) ON CONFLICT DO NOTHING;
 SELECT * INTO previo FROM public.hipercell_importaciones WHERE solicitud=p_solicitud FOR UPDATE;
 IF previo.usuario_id<>auth.uid() OR previo.entrada IS DISTINCT FROM entrada THEN RAISE EXCEPTION 'La solicitud ya fue utilizada con otros datos.'; END IF;
 IF previo.resultado IS NOT NULL THEN RETURN previo.resultado; END IF;
 FOR fila IN SELECT value FROM jsonb_array_elements(p_filas) ORDER BY coalesce(value->'original'->>'id',''),value->'ficha'->>'referencia' LOOP
  ficha:=fila->'ficha'; clave:=lower(btrim(ficha->>'referencia'))||chr(31)||lower(btrim(coalesce(ficha->>'variante','')));
  IF clave=ANY(claves) THEN RAISE EXCEPTION 'Referencia repetida en el lote.'; END IF; claves:=array_append(claves,clave);
  modelos:='[]';
  FOR m IN SELECT value FROM jsonb_array_elements(ficha->'modelos') LOOP
   SELECT old INTO anterior FROM public.hipercell_fichas f, jsonb_array_elements(f.modelos) old
   WHERE f.producto_id=(fila->'original'->>'id')::bigint AND f.negocio_id=biz AND lower(btrim(old->>'nombre'))=lower(btrim(m->>'nombre')) AND old->>'estado'='confirmado'
   AND lower(btrim(f.referencia))=lower(btrim(ficha->>'referencia')) AND lower(btrim(f.variante))=lower(btrim(coalesce(ficha->>'variante','')));
   modelos:=modelos||jsonb_build_array(coalesce(anterior,jsonb_build_object('nombre',m->>'nombre','estado','pendiente','fuente','Importación; pendiente de revisión')));
  END LOOP;
  ficha:=jsonb_set(ficha,'{modelos}',modelos);
  -- La entrada de existencias nunca publica un producto nuevo.
  IF fila->'original' IS NULL OR fila->'original'='null'::jsonb THEN fila:=jsonb_set(fila,'{valores,activo}','false'); END IF;
  guardado:=public.hipercell_guardar_pantalla(fila->'valores',fila->'original',ficha,(fila->>'revision')::integer,p_moneda);
  v_resultado:=v_resultado||jsonb_build_array(guardado);
 END LOOP;
 UPDATE public.hipercell_importaciones SET resultado=v_resultado WHERE solicitud=p_solicitud;
 RETURN v_resultado;
END $$;
REVOKE ALL ON FUNCTION public.hipercell_importar_pantallas(uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hipercell_importar_pantallas(uuid,jsonb,text) TO authenticated;
COMMIT;
SELECT 'SQL 09 preparado: referencias y compatibilidades de Hipercell' AS resultado;

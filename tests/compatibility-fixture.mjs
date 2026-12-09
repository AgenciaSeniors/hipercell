import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
export const biz='46a2d035-836b-472c-9f1f-adcde294a923',other='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',stranger='33333333-3333-4333-8333-333333333333';
export async function fixture({applyCompatibility=true}={}){
const db=new PGlite();
await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA auth;CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT current_user::text$$;
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text);
CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id bigint GENERATED ALWAYS AS IDENTITY,name text,bucket_id text REFERENCES storage.buckets(id));`);
// Supplied template snapshot; this is not a fresh dump of production.
await db.exec(fs.readFileSync(new URL('./fixtures/template-schema.sql',import.meta.url),'utf8'));
// Columns used by the existing application but absent from the older snapshot.
await db.exec(`ALTER TABLE catalogo_negocios ADD COLUMN monedas jsonb DEFAULT '{"base":"CUP","activas":["CUP"],"tasas":{}}';
ALTER TABLE catalogo_productos ADD COLUMN imagenes_url jsonb DEFAULT '[]';
INSERT INTO auth.users VALUES('${owner}','owner@example.test'),('${stranger}','other@example.test');
INSERT INTO catalogo_negocios(id,nombre) VALUES('${biz}','Hipercell'),('${other}','Otro');
INSERT INTO catalogo_usuarios_negocio(user_id,negocio_id) VALUES('${owner}','${biz}'),('${stranger}','${other}');
INSERT INTO catalogo_categorias(id,negocio_id,nombre) VALUES(1,'${biz}','Pantallas'),(2,'${other}','Otros');
GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated;
GRANT SELECT ON catalogo_negocios,catalogo_usuarios_negocio,catalogo_categorias TO anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON catalogo_productos TO authenticated;
GRANT SELECT ON catalogo_productos TO anon;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;`);
await db.exec(fs.readFileSync(new URL('../supabase/04-proteger-hipercell.sql',import.meta.url),'utf8'));
await db.exec(fs.readFileSync(new URL('../supabase/08-papelera-hipercell.sql',import.meta.url),'utf8'));
if(applyCompatibility){const sql=fs.readFileSync(new URL('../supabase/09-referencias-compatibilidades.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);}

return db;
}

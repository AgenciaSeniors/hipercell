import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {fixture,biz,other,owner,stranger} from './compatibility-fixture.mjs';
const sql=fs.readFileSync(new URL('../supabase/09-referencias-compatibilidades.sql',import.meta.url),'utf8');
test('migration preserves original policies and the other business; read-only inspection changes nothing',async()=>{
 const db=await fixture({applyCompatibility:false});
 const policies=()=>db.query("SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename LIKE 'catalogo_%' ORDER BY tablename,policyname");
 const before=(await policies()).rows;
 await db.exec(`INSERT INTO catalogo_productos(negocio_id,categoria_id,nombre,precio,stock,activo,imagen_url,imagenes_url) VALUES('${other}',2,'Ajeno',10,3,true,'https://example.test/a.jpg','["https://example.test/a.jpg","https://example.test/b.jpg","https://example.test/c.jpg","https://example.test/d.jpg"]');`);
 const original=(await db.query('SELECT to_jsonb(p) AS p FROM catalogo_productos p WHERE negocio_id=$1',[other])).rows;
 await db.exec(sql);await db.exec(sql);assert.deepEqual((await policies()).rows,before);
 assert.deepEqual((await db.query('SELECT to_jsonb(p) AS p FROM catalogo_productos p WHERE negocio_id=$1',[other])).rows,original);
 await db.exec(`SET ROLE authenticated;SET request.jwt.claim.sub='${stranger}';`);assert.equal((await db.query("UPDATE catalogo_productos SET stock=4 WHERE negocio_id=$1 RETURNING id",[other])).rows.length,1);
 assert.equal((await db.query('SELECT * FROM hipercell_fichas')).rows.length,0);
 await db.exec('RESET ROLE;');const inspection=fs.readFileSync(new URL('../supabase/00-revision-esquema-solo-lectura.sql',import.meta.url),'utf8');
 const report=(await db.query(inspection)).rows[0].revision_esquema;assert.ok(report.columnas.some(c=>c.tabla==='catalogo_productos'&&c.columna==='precio'&&c.tipo==='numeric(12,2)'));assert.ok(report.columnas.some(c=>c.columna==='stock'&&c.tipo==='integer'));assert.equal(report.sql09_instalado,true);assert.deepEqual((await policies()).rows,before);
 await db.close();
});
test('unreviewed schema aborts before creating private tables',async()=>{
 const db=await fixture({applyCompatibility:false});await db.exec('ALTER TABLE catalogo_productos ALTER COLUMN stock TYPE bigint;');await assert.rejects(db.exec(sql),/Esquema sin revisar/);await db.exec('ROLLBACK;');assert.equal((await db.query("SELECT to_regclass('public.hipercell_fichas') AS t")).rows[0].t,null);await db.close();
});
test('local baseline matches the supplied production metadata before applying SQL09',async()=>{
 const expected=JSON.parse(fs.readFileSync(new URL('./fixtures/production-schema-metadata.json',import.meta.url),'utf8'));
 const db=await fixture({applyCompatibility:false});
 try{
  const inspection=fs.readFileSync(new URL('../supabase/00-revision-esquema-solo-lectura.sql',import.meta.url),'utf8');
  const actual=(await db.query(inspection)).rows[0].revision_esquema;
  const sorted=(rows,key)=>[...rows].sort((a,b)=>key(a).localeCompare(key(b)));
  assert.deepEqual(sorted(actual.columnas,c=>c.tabla+'.'+c.columna),sorted(expected.columnas,c=>c.tabla+'.'+c.columna));
  assert.deepEqual(actual.rls,expected.rls);assert.deepEqual(actual.politicas,expected.politicas);
  // Nullability is already compared column by column above. The local engine also
  // lists NOT NULL in pg_constraint; the supplied server report lists it only in columnas.
  const constraints=rows=>rows.filter(r=>!r.definicion.startsWith('NOT NULL')).map(r=>({...r,definicion:r.definicion.replace(/\s+/g,'').replaceAll('public.','')}));
  assert.deepEqual(constraints(actual.restricciones),constraints(expected.restricciones));
  assert.equal(actual.fotos_sql04,expected.fotos_sql04);assert.equal(expected.sql09_instalado,false);assert.equal(actual.sql09_instalado,false);
  await db.exec(sql);assert.equal((await db.query(inspection)).rows[0].revision_esquema.sql09_instalado,true);
 }finally{await db.close();}
});

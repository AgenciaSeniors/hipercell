import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixture} from './compatibility-fixture.mjs';

test('post-install read-only check detects missing SQL09 and validates installed privileges', async()=>{
 const db=await fixture({applyCompatibility:false});
 try{
  const query=fs.readFileSync(new URL('../supabase/10-verificar-compatibilidades-solo-lectura.sql',import.meta.url),'utf8');
  let report=(await db.query(query)).rows[0].verificacion_compatibilidades;
  assert.equal(report.guardar_instalado,false);
  assert.equal(report.fichas_sin_lectura_anonima,false);
  await db.exec(fs.readFileSync(new URL('../supabase/09-referencias-compatibilidades.sql',import.meta.url),'utf8'));
  report=(await db.query(query)).rows[0].verificacion_compatibilidades;
  assert.equal(Object.keys(report).length,13);
  for(const [name,passed] of Object.entries(report))assert.equal(passed,true,name);
 }finally{await db.close();}
});

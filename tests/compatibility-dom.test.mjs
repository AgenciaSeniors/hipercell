import {Window} from 'happy-dom';
import {fixture,biz,owner} from './compatibility-fixture.mjs';
import fs from 'node:fs';import assert from 'node:assert/strict';
const db=await fixture();await db.exec(`SET ROLE authenticated;SET request.jwt.claim.sub='${owner}';`);
const root=new URL('../',import.meta.url),read=n=>fs.readFileSync(new URL(n,root),'utf8');
const json=v=>v!=null&&typeof v==='object'?JSON.stringify(v):v;
class Query{
 constructor(t){assert.ok(['catalogo_usuarios_negocio','catalogo_negocios','catalogo_productos','catalogo_categorias','hipercell_fichas'].includes(t));this.table=t;this.params=[];this.filters=[];this.op='read';}
 select(s){this.columns=s;return this;}eq(k,v){this.params.push(v);this.filters.push(`${k}=$${this.params.length}`);return this;}is(k,v){assert.equal(v,null);this.filters.push(`${k} IS NULL`);return this;}
 order(k){this.orderBy=k;return this;}range(a,b){this.offset=a;this.limit=b-a+1;return this;}insert(v){this.op='insert';this.values=v;return this;}update(v){this.op='update';this.values=v;return this;}
 async result(single=false){
  let sql;const parameters=[...this.params],where=this.filters.length?' WHERE '+this.filters.join(' AND '):'';
  if(this.op==='read')sql=`SELECT ${this.columns} FROM ${this.table}${where}${this.orderBy?' ORDER BY '+this.orderBy:''}${this.limit?' LIMIT '+this.limit+' OFFSET '+this.offset:''}`;
  else{const keys=Object.keys(this.values);const slots=keys.map(k=>{parameters.push(json(this.values[k]));return '$'+parameters.length;});sql=this.op==='insert'?`INSERT INTO ${this.table}(${keys.join(',')}) VALUES(${slots.join(',')}) RETURNING ${this.columns}`:`UPDATE ${this.table} SET ${keys.map((k,i)=>k+'='+slots[i]).join(',')}${where} RETURNING ${this.columns}`;}
  try{const rows=(await db.query(sql,parameters)).rows.map(r=>r.precio!=null?{...r,precio:Number(r.precio)}:r);return {data:single?(rows[0]||null):rows,error:null};}catch(error){return {data:null,error:{message:error.message}};}
 }
 maybeSingle(){return this.result(true);}single(){return this.result(true);}then(a,b){return this.result().then(a,b);}
}
let rpcCalls=0;
const client={from:t=>new Query(t),auth:{getUser:async()=>({data:{user:{id:owner}}}),getSession:async()=>({data:{session:{}}}),onAuthStateChange(){},signOut:async()=>({})},rpc:async(name,args)=>{
 assert.ok(['hipercell_guardar_pantalla','hipercell_importar_pantallas','hipercell_estadisticas'].includes(name));rpcCalls++;
 if(name==='hipercell_estadisticas')return {data:{visitas:0},error:null};
 const keys=Object.keys(args);try{const data=(await db.query(`SELECT ${name}(${keys.map((k,i)=>`${k}=>$${i+1}`).join(',')}) AS value`,keys.map(k=>json(args[k])))).rows[0].value;return {data,error:null};}catch(error){return {data:null,error:{message:error.message}};}
}};
const w=new Window({url:'http://localhost/admin.html',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,enableJavaScriptEvaluation:true}});w.structuredClone=structuredClone;w.Option=function(t,v){const o=w.document.createElement('option');o.textContent=t;o.value=v;return o;};w.confirm=()=>true;w.fetch=()=>{throw Error('No se permite red real');};w.document.write(read('admin.html').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<link[^>]*>/g,''));w.supabase={createClient:()=>client};
for(const name of ['config.js','settings.js','vendor/qrcode.js','compatibility.js','compat-research.js','admin-api.js','compatibility-admin.js','admin-extras.js','admin.js'])w.eval(read(name));
const $=id=>w.document.getElementById(id),wait=async()=>{for(let i=0;i<200;i++){await new Promise(r=>setTimeout(r,10));if(!$('reload').disabled)return;}throw Error('El panel no terminó: '+$('admin-status').textContent);};await wait();assert.equal($('admin-pane').hidden,false,$('admin-status').textContent);
$('new-product').click();$('product-name').value='Pantalla de integración';$('product-price').value='1500';$('product-stock').value='5';$('product-category').value='1';$('compat-reference').value='TEST-LCD';$('compat-variant').value='Sin marco';
for(const nombre of ['Marca Alfa','Marca Beta','Marca Pendiente']){$('compat-search').value=nombre;$('compat-add').click();}
for(const row of [...$('compat-selected').children].slice(0,2)){const c=row.querySelector('input[type=checkbox]');c.checked=true;c.dispatchEvent(new w.Event('change'));const input=row.querySelector('input[aria-label^="Fuente"]');input.value='Revisado por proveedor';input.dispatchEvent(new w.Event('input'));}
$('product-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait();assert.equal($('product-list').children.length,1,$('admin-status').textContent);
let product=(await db.query('SELECT * FROM catalogo_productos')).rows[0];assert.equal(product.stock,5);assert.equal(product.activo,true);assert.equal((await db.query('SELECT revision FROM hipercell_fichas')).rows[0].revision,2);
$('reload').click();await wait();$('product-list').querySelector('button').click();assert.equal($('compat-reference').value,'TEST-LCD');assert.equal($('compat-selected').children.length,3);assert.equal($('compat-selected').querySelectorAll('input[type=checkbox]:checked').length,2);
// Real PR price action must keep the new private metadata after reloading it.
$('cancel-product').click();$('select-all-prices').checked=true;$('select-all-prices').dispatchEvent(new w.Event('change'));$('unit-price').value='1750';$('unit-price-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait();$('product-list').querySelector('button').click();assert.equal($('compat-reference').value,'TEST-LCD');assert.equal($('product-price').value,'1750');$('cancel-product').click();
$('import-text').value='referencia;variante;nombre;precio;stock;modelos\nTEST-LCD;Sin marco;Pantalla de integración;1800;2;Marca Nueva';$('import-mode').value='sumar';$('import-mode').dispatchEvent(new w.Event('input'));$('import-review').click();assert.equal($('import-apply').disabled,false,$('import-result').textContent);$('import-apply').click();await wait();assert.match($('import-result').textContent,/1 filas guardadas/);product=(await db.query('SELECT * FROM catalogo_productos')).rows[0];assert.equal(product.stock,7);assert.equal(Number(product.precio),1800);await db.exec('RESET ROLE;');assert.equal((await db.query('SELECT count(*) AS n FROM hipercell_importaciones')).rows[0].n,1);await db.exec(`SET ROLE authenticated;SET request.jwt.claim.sub='${owner}';`);
assert.equal((await db.query('SELECT modelos FROM hipercell_fichas')).rows[0].modelos.filter(m=>m.estado==='pendiente').length,2);
// Read through the actual public adapter while acting as anon. No private table is used.
const pub=new Window({url:'http://localhost/index.html',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,enableJavaScriptEvaluation:true}});pub.eval(read('supabase-data.js'));await db.exec('RESET ROLE;SET ROLE anon;');
const fetcher=async url=>{const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];let rows;
 if(table==='rpc/hipercell_fichas_publicas')rows=(await db.query('SELECT * FROM hipercell_fichas_publicas()')).rows;
 else{assert.ok(['catalogo_negocios','catalogo_productos','catalogo_categorias'].includes(table));const q=new Query(table).select(u.searchParams.get('select'));for(const [k,v] of u.searchParams)if(v.startsWith('eq.'))q.eq(k,v.slice(3));q.order((u.searchParams.get('order')||'id.asc').split('.')[0]);q.range(Number(u.searchParams.get('offset')||0),Number(u.searchParams.get('offset')||0)+Number(u.searchParams.get('limit')||1)-1);const r=await q.result();if(r.error)throw Error(r.error.message);rows=r.data;}
 return {ok:true,json:async()=>rows};};
const loaded=await pub.HipercellCatalog.load(w.HIPERCELL_CONFIG,fetcher);assert.equal(loaded.products.length,1);assert.deepEqual([...loaded.products[0].compatibleModels],['Marca Alfa','Marca Beta']);assert.equal(loaded.products[0].stock,7);assert.equal(loaded.products[0].reference,'TEST-LCD');assert.ok(!JSON.stringify(loaded).includes('Marca Pendiente'));assert.ok(!JSON.stringify(loaded).includes(owner));
pub.document.write(read('index.html').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<link[^>]*>/g,''));pub.Option=function(t,v){const o=pub.document.createElement('option');o.textContent=t;o.value=v;return o;};pub.HIPERCELL_CONFIG=w.HIPERCELL_CONFIG;pub.HipercellCatalog={load:async()=>loaded,contact:async()=>loaded};pub.fetch=async()=>({ok:true,json:async()=>[]});pub.HTMLDialogElement.prototype.showModal=function(){this.open=true;};pub.HTMLDialogElement.prototype.close=function(){this.open=false;};
for(const name of ['settings.js','catalog-extras.js','app.js'])pub.eval(read(name));await new Promise(r=>setTimeout(r,50));
assert.equal(pub.document.querySelectorAll('.product-card').length,1,pub.document.getElementById('catalog-status').textContent);
for(const q of ['Marca Alfa','Marca Beta']){pub.document.getElementById('search').value=q;pub.document.getElementById('search').dispatchEvent(new pub.Event('input'));assert.equal(pub.document.querySelectorAll('.product-card').length,1);pub.document.querySelector('[data-add]').click();}
assert.equal(pub.document.getElementById('cart-count').textContent,'2');
pub.document.querySelector('[data-detail]').click();assert.match(pub.document.getElementById('detail-content').textContent,/TEST-LCD/);assert.match(pub.document.getElementById('detail-content').textContent,/Marca Alfa/);assert.ok(!pub.document.getElementById('detail-content').textContent.includes('Marca Pendiente'));
pub.document.getElementById('search').value='Marca Pendiente';pub.document.getElementById('search').dispatchEvent(new pub.Event('input'));assert.equal(pub.document.querySelectorAll('.product-card').length,0);
await db.exec(`RESET ROLE;SET ROLE authenticated;SET request.jwt.claim.sub='${owner}';`);
await db.query('INSERT INTO catalogo_productos(negocio_id,nombre,precio,stock) VALUES($1,$2,100,3)',[biz,'Pantalla heredada']);
$('reload').click();await wait();const legacyRow=[...$('product-list').children].find(r=>r.textContent.includes('Pantalla heredada'));legacyRow.querySelector('button').click();assert.equal($('compat-reference').required,false);$('product-price').value='200';$('product-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait();assert.equal(Number((await db.query("SELECT precio FROM catalogo_productos WHERE nombre='Pantalla heredada'")).rows[0].precio),200);assert.equal((await db.query('SELECT count(*) AS n FROM hipercell_fichas')).rows[0].n,1);
assert.ok(rpcCalls>=3);await w.happyDOM.close();await pub.happyDOM.close();await db.close();console.log('PASS integración DOM + PostgreSQL real aislado: formulario, confirmación/fuente, guardado y recarga, precio por lote, suma de existencias, RPC público sin pendientes ni datos privados.');

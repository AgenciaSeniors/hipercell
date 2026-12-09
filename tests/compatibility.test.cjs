const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../compatibility.js'),'utf8'),context);const D=context.window.HipercellCompatibilityData;
const biz='46a2d035-836b-472c-9f1f-adcde294a923';
const product={id:1,negocio_id:biz,categoria_id:2,nombre:'Pantalla',descripcion:'Fotos y stock',precio:10,stock:5,estado:'disponible',destacado:true,activo:true,imagen_url:'https://example.test/1.jpg',imagenes_url:['https://example.test/1.jpg'],hipercell_eliminado_en:null,compat_revision:4,compatibilidad:{referencia:'ABC',variante:'LCD',modelos:[{nombre:'Marca Modelo',estado:'confirmado',fuente:'Proveedor'}]}};
const header='referencia;variante;nombre;precio;stock;modelos\n';
test('stock modes preserve a single piece, photos, category and confirmations; new models stay pending',()=>{
 const text=header+'abc;LCD;Pantalla actualizada;20,50;3;Marca Modelo|Otro modelo';
 const sum=D.plan(text,'sumar',[product],biz)[0],replace=D.plan(text,'reemplazar',[product],biz)[0];
 assert.equal(sum.original.id,1);assert.equal(sum.revision,4);assert.equal(sum.valores.stock,8);assert.equal(replace.valores.stock,3);assert.equal(sum.valores.precio,20.5);assert.deepEqual([...sum.valores.imagenes_url],product.imagenes_url);assert.equal(sum.valores.categoria_id,2);assert.equal(sum.ficha.modelos[0].estado,'confirmado');assert.equal(sum.ficha.modelos[1].estado,'pendiente');assert.equal(product.stock,5);
});
test('new CSV references create hidden products without invented stock or confirmations',()=>{
 const row=D.plan(header+'NEW;;Nueva;0;0;Modelo','sumar',[],biz)[0];assert.equal(row.original,null);assert.equal(row.valores.stock,0);assert.equal(row.valores.activo,false);assert.equal(row.ficha.modelos[0].estado,'pendiente');assert.equal(row.valores.negocio_id,biz);
});
test('import rejects trash, foreign pieces, duplicate references, invalid amounts and ambiguous stock',()=>{
 const row='ABC;LCD;Pantalla;10;3;M';
 for(const p of [{...product,hipercell_eliminado_en:'2026-12-08'},{...product,negocio_id:'other'},{...product,stock:null}])assert.throws(()=>D.plan(header+row,'sumar',[p],biz));
 for(const text of [header+row+'\n'+row,header+'NEW;;Nueva;NaN;1;M',header+'NEW;;Nueva;-1;1;M',header+'NEW;;Nueva;1;1.5;M',header+'NEW;;Nueva;1;9007199254740992;M',header+'NEW;;Nueva;10;1;Model;extra'])assert.throws(()=>D.plan(text,'reemplazar',[],biz));
 assert.throws(()=>D.plan(header+row,'invalid',[],biz));assert.throws(()=>D.plan('','sumar',[],biz));
});
test('confirmed models require a source and names are unique within each reference',()=>{
 assert.throws(()=>D.ficha({referencia:'X',variante:'',modelos:[{nombre:'M',estado:'confirmado',fuente:''}]}));
 assert.throws(()=>D.ficha({referencia:'X',variante:'',modelos:[{nombre:'M',estado:'pendiente',fuente:''},{nombre:' m ',estado:'pendiente',fuente:''}]}));
 assert.equal(D.ficha(product.compatibilidad).modelos.length,1);assert.notEqual(D.key('A|B','C'),D.key('A','B|C'));
});
test('import uses the numeric(12,2) and integer limits from the template',()=>{
 const accepted=D.plan(header+'NEW;;Nueva;9999999999,99;2147483647;M','reemplazar',[],biz)[0];assert.equal(accepted.valores.stock,2147483647);assert.equal(accepted.valores.precio,9999999999.99);
 for(const row of ['NEW;;Nueva;10000000000;1;M','NEW;;Nueva;1;2147483648;M','NEW;;Nueva;1,234;1;M'])assert.throws(()=>D.plan(header+row,'reemplazar',[],biz));
 assert.throws(()=>D.plan(header+'ABC;LCD;Nueva;1;2147483647;M','sumar',[product],biz));
});

'use strict';
window.HipercellCompatibilityData=(()=>{
 const identity=v=>String(v??'').trim().toLowerCase();
 const search=v=>identity(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const key=(ref,variant)=>JSON.stringify([identity(ref),identity(variant)]);
 const maxPrice=9999999999.99,maxStock=2147483647;
 const columns=['id','negocio_id','categoria_id','nombre','descripcion','precio','stock','estado','destacado','activo','imagen_url','imagenes_url','hipercell_eliminado_en'];
 const original=p=>p?Object.fromEntries(columns.map(k=>[k,p[k]??null])):null;
 function ficha(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Ficha inválida.');
  const referencia=String(input.referencia??'').trim(),variante=String(input.variante??'').trim();
  if(!referencia||referencia.length>80||variante.length>160||!Array.isArray(input.modelos)||input.modelos.length>100)throw Error('Completa la referencia (máximo 80), variante (160) y hasta 100 modelos.');
  const seen=new Set();const modelos=input.modelos.map(m=>{
   const nombre=String(m?.nombre??'').trim(),fuente=String(m?.fuente??'').trim();
   if(!nombre||nombre.length>100||seen.has(identity(nombre))||!['pendiente','confirmado'].includes(m.estado)||fuente.length>500||(m.estado==='confirmado'&&fuente.length<3))throw Error('Revisa modelos repetidos y la fuente de cada confirmación.');
   seen.add(identity(nombre));return {nombre,estado:m.estado,fuente};
  });return {referencia,variante,modelos};
 }
 function plan(text,mode,products,businessId){
  if(!['sumar','reemplazar'].includes(mode))throw Error('Modo de stock inválido.');
  const lines=String(text).trim().split(/\r?\n/);if(lines.length<2||lines.length>501)throw Error('Incluye cabecera y entre 1 y 500 filas.');
  const separator=lines[0].includes('\t')?'\t':';';if(lines[0].split(separator).map(identity).join(';')!=='referencia;variante;nombre;precio;stock;modelos')throw Error('Cabecera: referencia;variante;nombre;precio;stock;modelos');
  const seen=new Set();return lines.slice(1).map((line,i)=>{
   const fields=line.split(separator).map(v=>v.trim());if(fields.length!==6)throw Error(`Fila ${i+2}: se requieren seis columnas sin separadores dentro de los campos.`);
   const [ref,variant,name,priceText,stockText,modelText]=fields,k=key(ref,variant);
   if(!name||name.length>160||!/^\d+(?:[.,]\d{1,2})?$/.test(priceText)||!/^\d+$/.test(stockText)||seen.has(k))throw Error(`Fila ${i+2}: nombre, precio, stock o referencia repetida.`);seen.add(k);
   const price=Number(priceText.replace(',','.')),quantity=Number(stockText);if(!Number.isSafeInteger(Math.round(price*100))||price>maxPrice||!Number.isSafeInteger(quantity)||quantity>maxStock)throw Error(`Fila ${i+2}: importe o stock fuera de rango.`);
   const p=products.find(p=>p.compatibilidad&&key(p.compatibilidad.referencia,p.compatibilidad.variante)===k);
   if(p&&(p.negocio_id!==businessId||p.hipercell_eliminado_en))throw Error(`Fila ${i+2}: pieza ajena o en la papelera.`);
   if(p&&mode==='sumar'&&p.stock==null)throw Error('No se puede sumar a un stock sin límite; usa reemplazar.');
   const stock=p&&mode==='sumar'?Number(p.stock)+quantity:quantity;if(!Number.isSafeInteger(stock)||stock<0||stock>maxStock)throw Error('Stock fuera de rango.');
   const old=p?.compatibilidad?.modelos||[],models=[...old];
   for(const nombre of modelText.split('|').map(s=>s.trim()).filter(Boolean))if(!models.some(m=>identity(m.nombre)===identity(nombre)))models.push({nombre,estado:'pendiente',fuente:'Carga masiva; pendiente de revisión'});
   const f=ficha({referencia:ref,variante:variant,modelos:models});
   const values=p?{...original(p)}:{negocio_id:businessId,categoria_id:null,descripcion:'',stock:0,estado:'disponible',destacado:false,activo:false,imagen_url:null,imagenes_url:[]};
   delete values.id;delete values.hipercell_eliminado_en;
   return {valores:{...values,nombre:name,precio:price,stock},original:original(p),ficha:f,revision:p?.compat_revision||0};
  });
 }
 return Object.freeze({identity,search,key,original,ficha,plan,maxPrice,maxStock});
})();

'use strict';
window.HipercellCompatibility=(()=>{
 const $=id=>document.getElementById(id),D=window.HipercellCompatibilityData;
 let selected=[],context=null,hooks=null,plan=null,requestId=null,signature='',generation=0;
 const suggestions=(window.HIPERCELL_RESEARCH?.filas||[]).flatMap(r=>r.compatibilidad_captura.split('/').map(n=>({nombre:r.marca+' '+n.trim(),estado:'pendiente',fuente:'Investigación '+r.id}))).filter(m=>m.nombre.length<=100&&!/[\u4e00-\u9fff]/.test(m.nombre));
 const unique=items=>[...new Map(items.map(m=>[D.identity(m.nombre),m])).values()];
 const dirty=()=>$('product-form').dispatchEvent(new Event('input',{bubbles:true}));
 function invalidate(){plan=null;requestId=null;$('import-apply').disabled=true;}
 function render(){
  $('compat-selected').replaceChildren();selected.forEach((m,i)=>{
   const row=document.createElement('div');row.className='compat-model-row';
   const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=m.estado==='confirmado';check.setAttribute('aria-label','Confirmado por dueño o proveedor: '+m.nombre);
   label.append(check,document.createTextNode(' '+m.nombre));const source=document.createElement('input');source.maxLength=500;source.value=m.fuente||'';source.setAttribute('aria-label','Fuente de '+m.nombre);source.placeholder='Quién lo confirmó / documento o referencia';source.addEventListener('input',()=>{m.fuente=source.value;dirty();});
   check.onchange=()=>{m.estado=check.checked?'confirmado':'pendiente';dirty();};
   const remove=document.createElement('button');remove.type='button';remove.textContent='Quitar';remove.onclick=()=>{selected.splice(i,1);render();dirty();};row.append(label,source,remove);$('compat-selected').append(row);
  });
  $('compat-options').replaceChildren();unique(suggestions).filter(m=>D.search(m.nombre).includes(D.search($('compat-search').value))&&!selected.some(s=>D.identity(s.nombre)===D.identity(m.nombre))).slice(0,25).forEach(m=>{
   const b=document.createElement('button');b.type='button';b.textContent=m.nombre+' · pendiente';b.title=m.fuente;b.onclick=()=>{selected.push(structuredClone(m));render();dirty();};$('compat-options').append(b);
  });$('compat-count').textContent=String(selected.length)+' modelos seleccionados';
 }
 function load(p){$('compat-reference').value=p?.compatibilidad?.referencia||'';$('compat-reference').required=!p||Boolean(p.compatibilidad);$('compat-variant').value=p?.compatibilidad?.variante||'';$('compat-search').value='';$('compat-feedback').textContent='';selected=structuredClone(p?.compatibilidad?.modelos||[]);render();}
 function read(){
  const editing=context?.products.find(p=>String(p.id)===String(hooks?.editingId()));
  if(editing&&!editing.compatibilidad&&!$('compat-reference').value.trim()&&!$('compat-variant').value.trim()&&!selected.length)return undefined;
  const f=D.ficha({referencia:$('compat-reference').value,variante:$('compat-variant').value,modelos:selected});
  if(context?.products.some(p=>String(p.id)!==String(hooks?.editingId())&&p.compatibilidad&&D.key(p.compatibilidad.referencia,p.compatibilidad.variante)===D.key(f.referencia,f.variante)))throw Error('La referencia y variante ya existen, incluida la papelera. Edita esa pieza.');return f;}
 $('compat-search').oninput=render;
 $('compat-add').onclick=()=>{const nombre=$('compat-search').value.trim();if(!nombre||nombre.length>100||selected.some(m=>D.identity(m.nombre)===D.identity(nombre)))return;selected.push({nombre,estado:'pendiente',fuente:'Introducción manual'});$('compat-search').value='';render();dirty();};
 for(const id of ['compat-reference','compat-variant'])$(id).addEventListener('input',()=>{selected=selected.map(m=>({...m,estado:'pendiente'}));render();dirty();});
 $('compat-autofill').onclick=()=>{
  const p=context?.products.find(p=>!p.hipercell_eliminado_en&&p.compatibilidad&&D.key(p.compatibilidad.referencia,p.compatibilidad.variante)===D.key($('compat-reference').value,$('compat-variant').value));
  if(!p){$('compat-feedback').textContent='No hay una referencia revisada coincidente.';return;}
  selected=structuredClone(p.compatibilidad.modelos.filter(m=>m.estado==='confirmado'));render();dirty();$('compat-feedback').textContent=`${selected.length} compatibilidades confirmadas recuperadas de esta referencia exacta.`;
 };
 for(const id of ['import-text','import-mode'])$(id).addEventListener('input',()=>{invalidate();$('import-result').textContent='Vuelve a revisar los cambios.';});
 $('import-review').onclick=()=>{
  invalidate();$('import-preview').replaceChildren();try{
   if(!context)throw Error('Inicia sesión y actualiza los datos.');
   plan=D.plan($('import-text').value,$('import-mode').value,context.products,context.business.id);requestId=crypto.randomUUID();signature=context.signature;
   for(const r of plan){const line=document.createElement('p');line.textContent=`${r.ficha.referencia} · ${r.ficha.variante||'sin variante'} → ${r.original?'Actualizar':'Crear oculto'} · stock ${r.original?.stock??'nuevo'} → ${r.valores.stock} · precio ${r.valores.precio} ${context.currency}`;$('import-preview').append(line);}
   $('import-result').textContent=`${plan.length} filas preparadas. La carga actualiza nombre, precio y existencias; conserva fotos y añade modelos pendientes.`;syncLocks(false);
  }catch(error){invalidate();$('import-result').textContent=error.message;}
 };
 $('import-apply').onclick=()=>{
  if(!plan||!context||hooks.locked())return;
  if(signature!==context.signature){invalidate();$('import-result').textContent='Los datos cambiaron; revisa de nuevo.';return;}
  if(!hooks.discardChanges())return;
  if(!window.confirm(`¿Guardar ${plan.length} filas en Hipercell? Se actualizarán nombre, precio y existencias en ${context.currency}. Los nuevos productos quedarán ocultos.`))return;
  const rows=structuredClone(plan),id=requestId,currency=context.currency,api=context.api,token=generation;invalidate();
  hooks.run(async()=>{try{
   const saved=await api.importProducts(id,rows,currency);if(token!==generation||!context)return;
   hooks.closeEditor();await hooks.reload();$('import-result').textContent=`${saved.length} filas guardadas. Nuevos modelos pendientes y productos nuevos ocultos.`;
  }catch(error){if(token!==generation)return;hooks.requireRefresh();$('import-result').textContent='No se pudo confirmar el resultado. Actualiza los datos antes de repetir. '+error.message;}});
 };
 function setContext(products,business,api){let monedas=business.monedas;if(typeof monedas==='string')monedas=JSON.parse(monedas);const nextSignature=JSON.stringify([products,monedas.base]);
  if(context&&context.signature!==nextSignature)invalidate();context={products,business,api,currency:monedas.base,signature:nextSignature};}
 function syncLocks(locked){$('import-apply').disabled=Boolean(locked)||!plan;$('import-review').disabled=Boolean(locked)||!context;}
 window.addEventListener('hipercell:logout',()=>{generation++;context=null;selected=[];invalidate();$('compat-selected').replaceChildren();$('compat-options').replaceChildren();$('import-preview').replaceChildren();$('import-result').textContent='';$('import-text').value='';});
 return {load,read,setContext,syncLocks,init:value=>{hooks=value;}};
})();

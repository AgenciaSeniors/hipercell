'use strict';
window.createHipercellAdminAPI = (client, config) => {
  let authorized = false;
  let baseCurrency=null;
  const businessId = config.businessId;
  const bucket = 'hipercell_imagenes';
  const columns = 'id,negocio_id,categoria_id,nombre,descripcion,precio,stock,estado,destacado,activo,imagen_url,imagenes_url,hipercell_eliminado_en';
  const editable = ['nombre','descripcion','precio','stock','categoria_id','estado','destacado','activo','imagen_url','imagenes_url','hipercell_eliminado_en'];
  const safeId = value => /^\d+$/.test(String(value));
  function guard() { if (!authorized) throw new Error('Inicia sesión con el administrador de Hipercell.'); }
  function fail(error) { if (error) throw new Error(error.message || 'No se pudo completar la operación.'); }
  function checkedPhotos(photos) {
    if (!Array.isArray(photos) || photos.length > 3) throw new Error('Máximo tres fotos por producto.');
    const urls = photos.map(value => {
      let url;
      try { url = new URL(value); } catch { throw new Error('Foto inválida.'); }
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Foto inválida.');
      return url.href;
    });
    if (new Set(urls).size !== urls.length) throw new Error('No repitas la misma foto.');
    return urls;
  }
  async function authorize() {
    authorized = false;
    const {data,error} = await client.auth.getUser(); fail(error);
    if (!data?.user?.id) throw new Error('La sesión no es válida.');
    const link = await client.from('catalogo_usuarios_negocio').select('user_id,negocio_id,rol')
      .eq('user_id',data.user.id).eq('negocio_id',businessId).maybeSingle(); fail(link.error);
    if (!link.data || link.data.user_id !== data.user.id || link.data.negocio_id !== businessId)
      throw new Error('Esta cuenta no está vinculada a Hipercell.');
    authorized = true; return data.user;
  }
  function clear() { authorized = false; }
  async function all(table, select) {
    guard(); const rows=[];
    for (let offset=0;;offset+=500) {
      const result=await client.from(table).select(select).eq('negocio_id',businessId).order(table==='hipercell_fichas'?'producto_id':'id').range(offset,offset+499);
      fail(result.error);
      if (!Array.isArray(result.data) || result.data.some(row=>row.negocio_id!==businessId)) throw new Error('Respuesta del negocio inválida.');
      rows.push(...result.data); if (result.data.length<500) return rows;
    }
  }
  async function listProducts() {
    const [products,fichas]=await Promise.all([all('catalogo_productos',columns),all('hipercell_fichas','producto_id,negocio_id,referencia,variante,modelos,revision')]);
    const byId=new Map(fichas.map(f=>[String(f.producto_id),f]));
    return products.map(p=>{const f=byId.get(String(p.id));return {...p,compat_revision:f?.revision||0,compatibilidad:f?{referencia:f.referencia,variante:f.variante,modelos:f.modelos}:null};});
  }
  const listCategories = () => all('catalogo_categorias','id,negocio_id,nombre,orden,activo');
  async function getBusiness() {
    guard(); const result=await client.from('catalogo_negocios').select('id,nombre,whatsapp,monedas,direccion,instagram,facebook,horario,horario_semanal')
      .eq('id',businessId).single(); fail(result.error);
    if (result.data?.id!==businessId) throw new Error('No se encontró Hipercell.'); let currencies=result.data.monedas;if(typeof currencies==='string')currencies=JSON.parse(currencies);baseCurrency=currencies.base;return result.data;
  }
  async function productValues(input) {
    guard(); const name=String(input.nombre || '').trim();
    const price=input.precio==null || input.precio==='' ? NaN : Number(input.precio);
    const stock=input.stock==null || input.stock==='' ? null : Number(input.stock);
    if (!name || !Number.isFinite(price) || price<0||price>9999999999.99) throw new Error('Completa el nombre y un precio válido.');
    if (stock!=null && (!Number.isSafeInteger(stock) || stock<0||stock>2147483647)) throw new Error('Stock inválido.');
    if (!['disponible','agotado'].includes(input.estado)) throw new Error('Disponibilidad inválida.');
    const category=input.categoria_id==null || input.categoria_id==='' ? null : String(input.categoria_id);
    if (category!=null) {
      if (!safeId(category)) throw new Error('Categoría inválida.');
      const result=await client.from('catalogo_categorias').select('id,negocio_id').eq('id',category).eq('negocio_id',businessId).maybeSingle();
      fail(result.error); if (!result.data || result.data.negocio_id!==businessId) throw new Error('La categoría no pertenece a Hipercell.');
    }
    const photos=checkedPhotos(input.imagenes_url || []);
    return {negocio_id:businessId,nombre:name,descripcion:String(input.descripcion || ''),precio:price,stock,categoria_id:category,
      estado:input.estado,destacado:input.destacado===true,activo:input.activo===true,imagenes_url:photos,imagen_url:photos[0] || null};
  }
  async function saveProduct(input, baseline=null) {
    if(baseline?.hipercell_eliminado_en)throw new Error('Restaura el producto desde la papelera antes de editarlo.');
    const values=await productValues(input);
    if(input.compatibilidad!==undefined){
      if(baseline && (!safeId(baseline.id)||baseline.negocio_id!==businessId))throw new Error('Producto ajeno o inválido.');
      const f=window.HipercellCompatibilityData.ficha(input.compatibilidad);
      const result=await client.rpc('hipercell_guardar_pantalla',{p_valores:values,p_original:window.HipercellCompatibilityData.original(baseline),p_ficha:f,p_revision:baseline?.compat_revision||0,p_moneda:input.moneda_base||baseCurrency});
      fail(result.error);if(!result.data||result.data.negocio_id!==businessId)throw new Error('No se pudo confirmar el producto. Actualiza los datos.');return result.data;
    }
    let query;
    if (!baseline) query=client.from('catalogo_productos').insert(values);
    else {
      if (!safeId(baseline.id) || baseline.negocio_id!==businessId) throw new Error('Producto ajeno o inválido.');
      query=client.from('catalogo_productos').update(values).eq('id',baseline.id).eq('negocio_id',businessId);
      // Si otra sesión cambió el producto, no sobrescribir sus cambios.
      for (const field of editable) {
        const value=baseline[field];
        query=value==null ? query.is(field,null) : query.eq(field,field==='imagenes_url' ? JSON.stringify(value) : value);
      }
    }
    const result=await query.select(columns).maybeSingle(); fail(result.error);
    if (!result.data || result.data.negocio_id!==businessId) throw new Error('El producto cambió en otra sesión. Vuelve a cargarlo antes de guardar.');
    return result.data;
  }
  function unitPrice(value) {
    if (!['string','number'].includes(typeof value)) throw new Error('Introduce un precio válido, con hasta dos decimales.');
    const text=String(value).trim();
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) throw new Error('Introduce un precio válido, con hasta dos decimales.');
    const price=Number(text.replace(',','.'));
    if (!Number.isFinite(price) || !Number.isSafeInteger(Math.round(price*100))||price>9999999999.99) throw new Error('El precio es demasiado grande.');
    return price;
  }
  async function setUnitPrice(baselines, value) {
    guard(); const price=unitPrice(value);
    if (!Array.isArray(baselines) || !baselines.length) throw new Error('Selecciona al menos un producto.');
    const seen=new Set();
    // Validar el lote completo antes de escribir; la papelera queda excluida.
    for (const row of baselines) {
      if (!row || !safeId(row.id) || row.negocio_id!==businessId || row.hipercell_eliminado_en || seen.has(String(row.id)))
        throw new Error('La selección contiene productos ajenos, repetidos o en la papelera. Actualiza la lista.');
      if (row.precio==null || row.precio==='' || !Number.isFinite(Number(row.precio)) || Number(row.precio)<0)
        throw new Error('Un producto no tiene un precio de referencia válido. Actualiza la lista.');
      seen.add(String(row.id));
    }
    const updated=[],failed=[];
    for (const row of baselines) {
      try {
        guard();
        // Cambiar solo el precio, sin sobrescribir stock, fotos u otros cambios.
        const result=await client.from('catalogo_productos').update({precio:price})
          .eq('id',row.id).eq('negocio_id',businessId).eq('precio',row.precio)
          .is('hipercell_eliminado_en',null).select(columns).maybeSingle();
        fail(result.error);
        if (!result.data || result.data.negocio_id!==businessId || String(result.data.id)!==String(row.id) || Number(result.data.precio)!==price)
          throw new Error('El precio o el estado cambió en otra sesión, o no se pudo confirmar el cambio.');
        updated.push(result.data);
      } catch (error) { failed.push({id:row.id,message:error.message || 'No se pudo confirmar el cambio.'}); }
    }
    // Las peticiones son individuales: un fallo no revierte las ya confirmadas.
    return {updated,failed};
  }
  async function setTrashed(baseline, trashed) {
    guard();
    if (!baseline || !safeId(baseline.id) || baseline.negocio_id!==businessId)throw new Error('Producto ajeno o inválido.');
    if(Boolean(baseline.hipercell_eliminado_en)===trashed)throw new Error('Actualiza la lista: el estado del producto cambió.');
    let query=client.from('catalogo_productos').update({activo:false,hipercell_eliminado_en:trashed?new Date().toISOString():null}).eq('id',baseline.id).eq('negocio_id',businessId);
    for(const field of editable){const value=baseline[field];query=value==null?query.is(field,null):query.eq(field,field==='imagenes_url'?JSON.stringify(value):value);}
    const result=await query.select(columns).maybeSingle();fail(result.error);
    if(!result.data || result.data.negocio_id!==businessId)throw new Error('El producto cambió en otra sesión. Actualiza la lista antes de repetir.');
    return result.data;
  }
  async function saveCategory(input, baseline=null) {
    guard(); const name=String(input.nombre || '').trim(); const order=Number(input.orden);
    if (!name || !Number.isSafeInteger(order) || order<0) throw new Error('Completa el nombre y un orden válido.');
    const values={negocio_id:businessId,nombre:name,orden:order,activo:input.activo===true};
    let query;
    if (!baseline) query=client.from('catalogo_categorias').insert(values);
    else {
      if (!safeId(baseline.id) || baseline.negocio_id!==businessId) throw new Error('Categoría inválida.');
      query=client.from('catalogo_categorias').update(values).eq('id',baseline.id).eq('negocio_id',businessId)
        .eq('nombre',baseline.nombre).eq('orden',baseline.orden).eq('activo',baseline.activo);
    }
    const result=await query.select('id,negocio_id,nombre,orden,activo').maybeSingle(); fail(result.error);
    if (!result.data || result.data.negocio_id!==businessId) throw new Error('La categoría cambió. Vuelve a cargarla.'); return result.data;
  }
  async function saveBusiness(input) {
    guard(); const phone=String(input.whatsapp || '').replace(/[\s()+-]/g,'');
    if (phone && !/^\d{8,15}$/.test(phone)) throw new Error('Introduce WhatsApp con código de país.');
    if (!/^[A-Z]{3}$/.test(input.currency || '')) throw new Error('Moneda inválida.');
    const business=await getBusiness();
    let previous=business.monedas;
    if (typeof previous==='string') previous=JSON.parse(previous);
    const monedas=input.monedas ? window.HipercellSettings.currencies(input.monedas) : previous?.base===input.currency ? previous : {base:input.currency,activas:[input.currency],tasas:{}};
    const values={whatsapp:phone,monedas};
    if (input.details) Object.assign(values,{direccion:String(input.details.direccion||'').trim().slice(0,500),instagram:window.HipercellSettings.social(input.details.instagram,'instagram'),facebook:window.HipercellSettings.social(input.details.facebook,'facebook'),horario:String(input.details.horario||'').trim().slice(0,1000),horario_semanal:window.HipercellSettings.schedule(input.details.horario_semanal)});
    const result=await client.from('catalogo_negocios').update(values)
      .eq('id',businessId).select('id,nombre,whatsapp,monedas,direccion,instagram,facebook,horario,horario_semanal').single(); fail(result.error); return result.data;
  }
  async function uploadPhoto(productId,file) {
    guard();
    if (config.photoBucket!==bucket || !safeId(productId)) throw new Error('No se puede subir la foto a este producto.');
    const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
    const ext=extensions[file.type];
    if (!ext || !Number.isFinite(file.size) || file.size<=0 || file.size>5242880) throw new Error('Usa JPG, PNG o WebP de hasta 5 MB.');
    const product=await client.from('catalogo_productos').select('id,negocio_id').eq('id',productId).eq('negocio_id',businessId).maybeSingle();
    fail(product.error); if (!product.data || product.data.negocio_id!==businessId) throw new Error('Producto ajeno o inexistente.');
    const path=`${businessId}/${productId}/${crypto.randomUUID()}.${ext}`;
    const result=await client.storage.from(bucket).upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false}); fail(result.error);
    const {data}=client.storage.from(bucket).getPublicUrl(path);
    const url=new URL(data.publicUrl);
    if (url.protocol!=='https:' || url.origin!==new URL(config.supabaseUrl).origin) throw new Error('URL de foto inesperada.');
    return url.href;
  }
  async function importProducts(requestId,rows,currency){
    guard();if(!Array.isArray(rows)||!rows.length||rows.length>500)throw new Error('Lote inválido.');
    const result=await client.rpc('hipercell_importar_pantallas',{p_solicitud:requestId,p_filas:rows,p_moneda:currency});fail(result.error);
    if(!Array.isArray(result.data)||result.data.length!==rows.length||result.data.some(p=>p.negocio_id!==businessId))throw new Error('Resultado del lote sin confirmar; actualiza los datos.');
    return result.data;
  }
  async function statistics(days) {
    guard(); const result=await client.rpc('hipercell_estadisticas',{p_dias:Number(days)});
    if(result.error)throw new Error('No se pudieron leer las estadísticas. Comprueba que se haya ejecutado el SQL 07.');
    return result.data;
  }
  return Object.freeze({authorize,clear,listProducts,listCategories,getBusiness,saveProduct,saveCategory,saveBusiness,statistics,uploadPhoto,checkedPhotos,setTrashed,unitPrice,setUnitPrice,importProducts});
};

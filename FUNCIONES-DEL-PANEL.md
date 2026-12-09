# Funciones añadidas a Hipercell

## Ajustes

WhatsApp de atención, dirección, Instagram y Facebook. Los enlaces sociales deben ser HTTPS de la red correspondiente. Quedan visibles en el catálogo cuando están configurados.

Horario semanal con apertura/cierre y días cerrados; se pueden definir turnos que pasan de medianoche. El catálogo calcula abierto/cerrado en America/Havana, independientemente del huso del visitante. El horario informa, pero no impide abrir WhatsApp fuera de horario. Se puede desactivar su visualización y añadir una nota.

Moneda base y monedas disponibles, con tasas manuales. La estructura de Supabase conserva el formato de la plantilla: una tasa es el número de unidades de moneda base por una unidad de la moneda destino. Con base CUP y USD=400, un producto de 800 CUP se muestra como 2 USD. El cliente selecciona moneda; precios, detalle, carrito y mensaje usan esa moneda. No se convierten los precios almacenados al cambiar la base. Si la tasa cambia mientras el cliente prepara el pedido, se pide actualizar antes de enviarlo.

## Compartir y QR

El panel propone https://agenciaseniors.com/hipercell/. Permite editar el enlace, copiarlo, generar QR y descargar SVG para imprimir. Generación local con qrcode-generator 1.4.4, licencia MIT, sin enviar el enlace a un servicio de QR. El QR apunta al enlace escrito; aún no estará accesible hasta publicar. Editar este enlace no publica la web. La personalización del campo de enlace se conserva durante la sesión abierta del panel; la dirección propuesta está en config.js.

## Estadísticas

El usuario confirmó la ejecución de supabase/07-estadisticas-hipercell.sql en el proyecto actual. Para una instalación nueva, ejecutar ese archivo en SQL Editor. Es repetible y crea una tabla y dos funciones dedicadas a Hipercell; no modifica catalogo_eventos ni el esquema de otros clientes. El catálogo sigue funcionando antes de aplicar el SQL, pero la pestaña no podrá leer estadísticas.

Visitas y productos vistos se deduplican por sesión del navegador. Pedidos y consultas registran aperturas de WhatsApp, con productos y cantidades. El ranking de solicitudes suma unidades solicitadas. Hay períodos de 7 días, 30 días y todo el historial. No se registran ventas confirmadas, datos de contacto de clientes ni contenido de mensajes. Abrir WhatsApp no demuestra que el usuario envió el mensaje o compró.

El registro público valida tipos, cantidades y que los productos estén visibles y pertenezcan a Hipercell. Solo su administrador puede consultar los resultados. Las métricas son orientativas: un cliente público puede generar eventos artificiales y una petición de actividad fallida no interrumpe la compra. No hay historial anterior al momento de activar esta función.

## Comprobación manual

Actualizar panel y catálogo con Ctrl+F5. Guardar horario, redes y una segunda moneda con tasa. Comprobar horarios y enlaces, cambiar moneda y revisar un pedido. Generar el QR y comprobarlo con un teléfono. Aplicar SQL 07, abrir el catálogo, ver un producto e iniciar un pedido; luego consultar Estadísticas. Las pruebas automatizadas del SQL se realizan en PostgreSQL aislado y no aplican cambios al proyecto real.

Esta versión incluye el diseño futurista del catálogo y el rediseño del panel. Todavía no se ha desplegado en Hostinger.


## Precio unitario para productos seleccionados

En Productos, marcar las casillas de los artículos que deben tener el mismo precio (o usar la casilla de la cabecera para seleccionar todos los que no estén en la papelera). Escribir el importe en «Aplicar precio unitario» y confirmar. Se muestra la moneda base; se aceptan coma o punto decimal, hasta dos decimales y precio cero. Las casillas incluyen productos ocultos y agotados si se seleccionan expresamente o se seleccionan todos.

La acción sustituye el campo `precio` de los productos seleccionados. Cada artículo sigue teniendo su propio precio: puede editarse individualmente después, y los nuevos productos se crean con el importe indicado en su formulario. No es una regla global persistente ni conserva un precio anterior para restaurar automáticamente. Fotos, stock, categorías, disponibilidad y demás campos permanecen intactos.

Cada actualización exige sesión administrativa, negocio de Hipercell, ID seleccionado, precio de referencia sin cambios y producto fuera de la papelera. Si otro administrador cambió el precio o movió el artículo a la papelera desde la carga de la lista, ese artículo queda sin confirmar en el lote. Las escrituras son por producto: puede haber resultados parciales. El panel indica cuántos cambios confirmó y los productos sin confirmar; bloquea nuevas escrituras hasta «Actualizar datos». Los cambios confirmados ya quedaron guardados y no se revierten automáticamente. No se repiten solicitudes de forma automática.

No necesita migraciones ni tablas nuevas. Utiliza los permisos RLS existentes sobre `catalogo_productos`. Los cambios de código no modifican precios hasta que el administrador utiliza la opción y confirma. Para habilitarla en Hostinger, desplegar la versión actualizada del panel y `admin-api.js`, `admin.js`, `admin-design.css`.

Validación: suite de 29 pruebas (incluidas las suites SQL aisladas), cuatro casos de precio por lote: alcance de selección y edición individual, validación previa, concurrencia/papelera y error de red parcial. Recorrido de panel en DOM con backend simulado: selección, cancelar, coma decimal, aplicación, edición individual, seleccionar todos sin papelera, resultados parciales, bloqueo, actualización y cierre de sesión. El navegador automatizado de este entorno no arranca; revisión visual pendiente. No se usaron datos reales para estas pruebas.


## Desarrollo local: referencias y compatibilidades · 8 diciembre 2026

Esta copia parte del commit 3b7a656f18ff5e16d265c976454faf589b15d7e4 de la PR #2; conserva precio por lote y edición individual. No se ha subido, integrado en main ni desplegado. El ZIP de publicación anterior no se reemplaza.

El formulario guarda referencia y variante en una ficha privada vinculada a un producto existente. Cada pieza conserva precio, stock y hasta tres fotos. La combinación referencia/variante es única también en papelera; restaurar o editar esa pieza evita duplicar sus existencias. Las sugerencias de la investigación siempre comienzan pendientes. Marcar una confirmación requiere una fuente y queda atribuido a la cuenta autenticada y a una fecha del servidor; eso no sustituye la comprobación técnica del dueño o proveedor.

Autocompletar recupera solo modelos confirmados de la misma referencia y variante. Cambiar esos identificadores en el formulario vuelve a dejar sus modelos pendientes. No se deducen relaciones transitivas entre modelos. Los productos anteriores sin ficha siguen siendo editables sin referencia; la referencia es obligatoria para productos nuevos y para fichas ya creadas.

La carga acepta texto separado por punto y coma o tabuladores, con cabecera `referencia;variante;nombre;precio;stock;modelos`. Separar modelos con `|`. No admite XLSX ni campos entrecomillados con separadores internos. Máximo 500 filas. Se revisan los cambios antes de confirmar. Se pueden reemplazar existencias o sumar una entrada al stock leído; se conserva la ficha previa y se añaden modelos pendientes. Nombre y precio se actualizan al valor indicado. Fotos, categoría y demás atributos previos se conservan. Nuevas piezas quedan ocultas. Las referencias en papelera se rechazan.

La operación SQL valida todo el lote y lo guarda en una transacción: un fallo revierte el lote. Comprueba producto original, revisión privada y moneda base. Un UUID por solicitud evita aplicar dos veces el mismo envío; reutilizarlo con otro contenido se rechaza. No hay repetición automática. Ante respuesta de red ambigua, actualizar datos antes de preparar otro lote: un nuevo UUID representa otra operación y podría sumar de nuevo.

La ficha privada no se agrega a catalogo_productos: su RLS de lectura y el RPC público separan modelos pendientes, fuentes y datos del revisor de lo visible en el catálogo. El RPC público devuelve referencias y nombres confirmados solo para productos y categorías visibles de Hipercell. El buscador y la ficha pública usan esos nombres, la referencia y la variante. Carrito, cantidades y estadísticas continúan usando el ID único del producto.

## SQL preparado, no ejecutado

`supabase/09-referencias-compatibilidades.sql` es el candidato de migración, requiere las migraciones previas 04, 07 y 08. Crea tablas y funciones específicas de Hipercell y un disparador que impide mover una pieza con ficha a otro negocio. No modifica precios, existencias ni políticas de otros negocios. Todavía no se ha aplicado al proyecto compartido. Consultar PUBLICACION.md para las comprobaciones pendientes y el orden de actualización.

## Comprobaciones de esta integración

`npm test` incluye el recorrido de interfaz DOM con PostgreSQL aislado real (PGlite): guardar/recargar, atribución de confirmaciones, precio por lote conservando ficha, suma de existencias y lectura pública sin modelos pendientes ni datos privados. Incluye pruebas SQL de aislamiento, unicidad, versión previa, moneda, rollback del lote, repetición del mismo UUID y nuevos modelos pendientes. No hay peticiones a servicios reales en las pruebas nuevas. La revisión visual se completó con Edge aislado y PostgreSQL ficticio: formulario en escritorio y móvil, carga masiva y ausencia de desbordamiento a 390 px. La revisión independiente sigue pendiente: cross-review no dispone de su sandbox Claude en Windows nativo.


## Validación ampliada del esquema · 8 diciembre 2026

Se ejecutan 38 pruebas. La nueva base aislada utiliza una copia del schema.sql original de la plantilla (tests/fixtures/template-schema.sql), con las columnas monedas e imagenes_url usadas por la aplicación existente y las migraciones 04 y 08. Es una reconstrucción verificable de los archivos disponibles, no un volcado actualizado de producción. Las pruebas comparan políticas antes/después del SQL 09 y conservan datos y permisos de otro negocio.

El SQL 09 ahora comprueba los tipos antes de crear objetos: id bigint, precio numeric(12,2), stock integer, galería jsonb y moneda jsonb. Si hay diferencias, aborta la transacción. Se alinearon los máximos de precio y stock del formulario y las cargas. Precios con más de dos decimales se rechazan al guardar la ficha. La comprobación de conflicto usa la versión original del producto y la revisión de la ficha; las pruebas no equivalen a una carga simultánea real de múltiples conexiones.

Para confirmar el esquema instalado, supabase/00-revision-esquema-solo-lectura.sql contiene un único SELECT de metadatos, sin leer productos ni usuarios ni crear/alterar objetos. La descripción OpenAPI pública respondió 401; no se intentó ampliar acceso ni se enviaron escrituras al servicio. Se necesita comparar el resultado de esa consulta antes de considerar la migración lista para el proyecto compartido.


## Contraste con metadatos aportados por el usuario · 9 diciembre 2026

El usuario aportó la salida de la consulta de solo lectura. La prueba de contrato compara los 24 campos reportados (tipo y obligatoriedad), las cuatro tablas con RLS activo, las diez restricciones PK/FK/CHECK y los nombres, roles y operaciones de siete políticas. Coinciden con la base reconstruida antes de SQL 09. Se contempla la representación local adicional de NOT NULL como restricciones: la obligatoriedad se compara expresamente por columna.

La función de fotos SQL 04 figura presente y SQL 09 figura sin instalar. El reporte no incluye las expresiones USING/WITH CHECK de las políticas, sus grants completos ni los cuerpos de funciones; por tanto, este contraste no es una auditoría completa de permisos del servidor. El resultado recibido se conserva en tests/fixtures/production-schema-metadata.json sin ejecutar contenido del archivo como SQL.

La suite completa termina con 39 pruebas superadas, incluyendo aplicar SQL09 en una base local cuyos metadatos de partida coinciden con los aportados. No se realizaron escrituras remotas ni se publicó código. El contraste solicitado de estructura queda resuelto; la revisión independiente permanece pendiente.

## Preparación de la entrega

La suite termina ahora con 40 pruebas superadas. Se añade la comprobación posinstalación de solo lectura: trece indicadores de presencia, RLS y permisos de los objetos nuevos, verificados antes y después de SQL09 en la base aislada. Se comprueba también que un producto anterior pueda editar su precio sin crear una ficha ni inventarle una referencia.

El paquete de Hostinger usa huellas en los nombres de scripts y estilos y renovación de los HTML. Se revisó el ZIP extraído en Edge aislado con PostgreSQL ficticio, tanto panel como catálogo; se comprobaron la búsqueda por modelo confirmado, ausencia de modelos pendientes y anchura móvil de 390 px sin desbordamiento. Se bloqueó todo acceso a servicios reales durante ese recorrido. La migración, la subida a GitHub y el despliegue siguen pendientes; la entrega incluye instrucciones, código fuente y recuperación del frontend.

Decisión posterior del usuario: omitir la revisión cruzada con Claude exclusivamente para esta entrega y continuar paso a paso con la actualización. Esto no constituye un veredicto independiente de aprobación. Se mantienen las comprobaciones propias ejecutadas y el orden SQL, verificación y despliegue.

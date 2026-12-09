# Entrega de referencias y compatibilidades

Esta entrega incluye el precio por lote de la PR #2 y la integración posterior. El usuario instaló SQL 09 en el proyecto compartido y aportó la verificación con los trece indicadores en true. La función pública respondió HTTP 200 con la clave pública existente. La nueva web aún está pendiente de subir a Hostinger. El catálogo se orienta a pantallas de celulares; se conservan la identidad visual y las funciones existentes.

Los productos anteriores sin ficha pueden seguir editándose sin asignarles una referencia. La referencia es obligatoria para productos nuevos y para fichas ya creadas. No se completan compatibilidades con suposiciones ni se carga inventario ficticio.

Por indicación explícita del usuario, se omite la revisión cruzada con Claude para esta entrega concreta. Las pruebas propias están ejecutadas; no se declara una aprobación independiente.

## Antes de sustituir archivos

En este proyecto, los pasos SQL 09 y verificación ya están completados, según el resultado aportado por el usuario. Se conserva el procedimiento para futuras instalaciones; no repetirlo para subir el frontend. El detalle está en `supabase/ESTADO-COMPATIBILIDADES.md`.

1. Conservar una copia descargada de la carpeta actual `public_html/hipercell/`. Esa copia es la recuperación exacta del hosting, incluso si difiere de GitHub.
2. Con acceso administrativo al proyecto Supabase existente, ejecutar completo `supabase/09-referencias-compatibilidades.sql` en SQL Editor. No repetir otras migraciones ni crear otro proyecto. Si hay un error, conservarlo y detener la subida.
3. Ejecutar `supabase/10-verificar-compatibilidades-solo-lectura.sql`. Los trece campos deben devolver `true`. La consulta revisa metadatos y permisos de los objetos nuevos; no sustituye una auditoría completa de las políticas anteriores.
4. Comprobar que la ruta pública `/rest/v1/rpc/hipercell_fichas_publicas` responde correctamente con la clave pública existente. Si PostgREST aún devuelve 404 tras confirmar la instalación, esperar la actualización del esquema antes de subir el frontend.

## Subida a Hostinger

El archivo `Hipercell-para-Hostinger.zip` contiene únicamente archivos que se sirven en la web. No subir la carpeta del repositorio, los SQL, las pruebas ni el ZIP de desarrollo.

1. Subir el ZIP dentro de `public_html/hipercell/` y extraer allí. `index.html` y `admin.html` deben quedar directamente en esa carpeta, sin una subcarpeta adicional. Sobrescribir los HTML y `.htaccess` del catálogo. La configuración de caché se limita a los tres HTML de esta carpeta.
2. Los scripts y estilos nuevos llevan una huella en el nombre. Conservar los archivos anteriores durante el cambio para las pestañas que ya estaban abiertas. Si se sube por archivos, cargar primero los JS/CSS, `assets/` y `vendor/`; cargar los HTML al final.
3. Eliminar del hosting el ZIP subido una vez extraído. No borrar productos ni archivos de Supabase.
4. Si existe una caché adicional de Hostinger o CDN, purgar solo `/hipercell/`. Abrir una pestaña nueva para la revisión.

## Comprobación tras la subida

- Catálogo en `https://agenciaseniors.com/hipercell/`: muestra productos reales, moneda y WhatsApp actuales; no aparecen datos ficticios por un fallo de conexión.
- Panel en `https://agenciaseniors.com/hipercell/admin.html`: el administrador puede iniciar sesión y editar un producto anterior. No cambiar precios ni existencias reales como prueba sin autorización del dueño.
- Revisar una ficha existente que el dueño haya preparado: búsqueda por referencia y por modelos confirmados, mismo producto y stock. Los modelos pendientes y sus fuentes privadas no aparecen públicamente.
- Revisar móvil, galería de hasta tres fotos, carrito, acceso al panel y contacto. Preparar el mensaje de WhatsApp sin necesidad de enviarlo para comprobar el destinatario.
- Antes de usar cargas masivas reales, el dueño debe aportar referencias, variantes, precio, existencias y compatibilidades verificadas. La captura del proveedor aporta sugerencias pendientes, no un inventario confirmado.

## Recuperación

Si la nueva web falla, restaurar los archivos de la copia del hosting. También se entrega `Hipercell-anterior-main.zip`, construido del main auditado, como alternativa identificada; no sustituye una copia exacta del hosting.

Conservar SQL 09: sus tablas adicionales no impiden usar el frontend anterior. No ejecutar DROP ni borrar fichas para recuperar la web. Restaurar los archivos no revierte los precios o existencias que se hayan cambiado desde el panel; esos datos requieren su propio respaldo.

## Estado del código

Base: PR #2, commit `3b7a656f18ff5e16d265c976454faf589b15d7e4`. Main auditado: `f7ddb27561dbf8f840502713caf81a3140e4916b`. Los cambios locales posteriores aún deben guardarse en GitHub y revisarse antes de integrar la entrega completa. No confundir la PR de precio por lote con toda esta versión.

Para generar el ZIP de hosting desde una copia de esta versión, ejecutar `python tools/build-hostinger.py`. Se crea `dist/Hipercell-para-Hostinger.zip`, con recursos versionados y sin SQL, pruebas ni dependencias de desarrollo. Subir únicamente su contenido a `public_html/hipercell/`.

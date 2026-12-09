# Instalación de compatibilidades de Hipercell

El usuario ejecutó SQL 09 en el proyecto existente y compartió el resultado de finalización. Después ejecutó `10-verificar-compatibilidades-solo-lectura.sql` y aportó este resultado:

```json
{"rls_fichas":true,"guardar_instalado":true,"rls_importaciones":true,"importar_instalado":true,"indice_referencias":true,"proteccion_traslado":true,"importaciones_privadas":true,"guardar_solo_autenticados":true,"consulta_publica_accesible":true,"consulta_publica_instalada":true,"fichas_sin_lectura_anonima":true,"importar_solo_autenticados":true,"fichas_sin_escritura_directa":true}
```

El agente comprobó por GET que el RPC público `hipercell_fichas_publicas` responde HTTP 200 con la clave pública y devuelve una lista. No se realizaron escrituras remotas desde el agente ni cambios de precios, stock o compatibilidades reales para probar.

Los indicadores comprueban la instalación y los permisos de los objetos nuevos; no constituyen una auditoría completa de las políticas anteriores. La revisión cruzada con Claude se omite por indicación explícita del usuario exclusivamente para esta entrega, sin atribuir una aprobación independiente.

Pendiente: integrar el código completo en GitHub, subir la nueva web a Hostinger y comprobar el funcionamiento autenticado en producción. No hace falta volver a ejecutar SQL 09 para subir los archivos.

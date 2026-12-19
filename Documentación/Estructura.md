# Estructura de la copia técnica

| Ruta | Función |
| --- | --- |
| `App/serve.js` | Sirve los recursos permitidos y las rutas de sincronización y archivos. Durante el ensayo escucha en la interfaz de bucle local. |
| `App/server/paths.js` | Selecciona una instalación ficticia en la carpeta hermana privada. |
| `App/server/db.js` | Guarda registros, revisiones y referencias en SQLite. |
| `App/server/backups.js` | Copia la base mediante SQLite. Conserva los archivos por identificador y los PDF de biblioteca por separado. La prueba invoca este módulo expresamente. |
| `App/js/storage.js`, `state.js`, `sync.js` | Conservan registros y cambios pendientes en IndexedDB y sincronizan al recuperar conexión. |
| `App/js/files.js`, `offline.js`, `App/sw.js` | Preparan la copia local y comprueban la interfaz, la ficha y los archivos disponibles. |
| `App/js/views`, `firstaid`, `tricks` | Pantallas del diario, material de consulta y entrenamiento. |

## Qué queda fuera del ensayo

Las integraciones de Garmin, notificaciones push, agenda y cocina permanecen desactivadas. Los programas de configuración de red, el arranque permanente, HTTPS y el mantenimiento periódico corresponden a una etapa posterior. El ensayo no se conecta a otra instalación.

Los contactos de guardería se obtienen de los registros del perfil. En un perfil vacío los campos quedan vacíos. Se mantienen los identificadores de almacenamiento para conservar la compatibilidad de formato. Los registros del navegador dependen del origen web y no se trasladan copiando la aplicación.

El estado «Listo para modo avión» puede coexistir con cambios por enviar. Comprueba los pendientes y la recepción en el servidor. La exportación manual contiene los registros y adjuntos disponibles en el dispositivo. La biblioteca de PDF y la configuración requieren conservación separada. El TXT exportado es una copia de consulta de la ficha.

## Créditos

El material integrado de primeros auxilios conserva el crédito a Sebastián Díaz Zúñiga y Fundación Franz Weber, © 2025, por «Primeros Auxilios en Animales de Compañía», unidades 1 a 6. La adaptación se identifica en la pantalla de fuentes bajo CC BY-NC-SA 4.0. La biblioteca de documentos independiente queda fuera de esta copia.

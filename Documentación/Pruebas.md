# Pruebas reproducibles

Requieren Node.js con `node:sqlite`, Playwright 1.62.1, Chrome y WebKit de Playwright disponibles. El servidor de la aplicación solo usa módulos de Node. Los navegadores y sus perfiles son herramientas de prueba independientes.

Ejecuta desde la carpeta que contiene `App` y `Pruebas`.

```text
node Pruebas/recuperacion.cjs
node Pruebas/offline.cjs chromium
node Pruebas/offline.cjs webkit
```

La primera prueba usa instancias del servidor de esta copia y tres perfiles ficticios en la carpeta privada de ensayos. Mantiene un único origen de navegador mediante un intermediario local. Genera una ficha, un paseo, un PNG y un PDF de prueba. Comprueba un rechazo, reintentos, la persistencia y la integridad de SQLite. Detiene el servidor, registra un cambio sin red, recupera el respaldo en un segundo perfil y comprueba que el pendiente llega una vez. Una nueva copia se recupera en un tercer perfil y se compara con el estado actualizado.

Las otras dos pruebas usan un servidor simulado, puertos temporales y una ventana móvil de 390 × 844. Simulan archivos ausentes, desconexión, reapertura, descarga de la ficha, alta, reintentos y fallos de almacenamiento. WebKit para Windows simula el indicador de conexión mientras el servidor interrumpe las respuestas. El directorio de descarga se fija explícitamente para que la prueba pueda leer el TXT. Cada motor debe emitir diez resultados correctos. Ninguno sustituye la validación en un teléfono físico.

Los ejemplos son ficticios. Conserva separados los perfiles de ensayo y la instalación operativa.

# OnyxApp · Diario de cuidado

Esta copia técnica permite ensayar el diario en el PC con datos ficticios. Funciona en la interfaz local, sin PIN y sin servicios externos. Cada ejecución de prueba obtiene un puerto temporal y un perfil independiente. No uses datos personales ni guardes esta dirección como acceso habitual.

## Inicio de un ensayo

Con Node.js 22.13 o posterior, desde esta carpeta, ejecuta `node App/serve.js --ensayo`. Abre la dirección local que muestra la consola en un perfil de navegador de prueba. Usa Ctrl+C para terminar el servidor. La ejecución sin `--ensayo` está bloqueada.

El servidor guarda los ejemplos en una carpeta hermana, `../Privado/Ensayos/<identificador>/Instalación`. El navegador conserva su propia copia por dirección. Si cambia el puerto, usa el nuevo perfil solo para un ensayo independiente. La [guía de pruebas](Documentaci%C3%B3n/Pruebas.md) explica cómo verificar una restauración manteniendo la misma dirección.

- [Ficha ficticia y paseo](Ejemplos/diario.json)
- [Pruebas de uso sin conexión y recuperación](Documentaci%C3%B3n/Pruebas.md)
- [Estructura y alcance](Documentaci%C3%B3n/Estructura.md)

La instalación cotidiana y los datos operativos quedan fuera de esta distribución.

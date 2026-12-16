# AIGuard

Suite de seguridad para monitorear instalaciones, gestionar visitas y operar accesos desde un mismo lugar. **Estado · Panel web y API 0.2 para piloto local.** Falta validar los servicios y el hardware de destino antes de operar en campo.

## Empezar

- [Cámaras en vivo, alertas y accesos por carril](docs/camaras-y-accesos-por-carril.md): arquitectura y pruebas antes de conectar hardware.
- [Instalación en la PC del piloto](docs/instalacion.md) con Python o Docker Compose, primer administrador, conexión a Frigate y Ollama, pruebas y recuperación.
- [Plan del frontend](docs/frontend.md) con 41 historias, pantallas, roles, criterios de aceptación y dependencias de la suite.
- [Visión y alcance original](docs/producto-y-piloto.md).

El piloto incluye API FastAPI, SQLite, recepción de eventos de Frigate, análisis en Ollama con capturas de FFmpeg, bandeja de alertas, toma y resolución por operador, auditoría, etiquetas humanas, métricas y consola de seguimiento. El contrato OpenAPI se sirve en `/openapi.json`. El servidor también ofrece la interfaz en la raíz. La entrega de mensajes externos queda para una etapa posterior.

Para ejecutar las pruebas en un entorno Python 3.12 con FFmpeg y ffprobe disponibles, instalar `requirements.txt` en un entorno virtual y correr `python -m unittest -v`. No se necesitan cámaras ni credenciales reales.

## Panel de operación

Al iniciar el servidor, abrir [el panel en la PC de destino](http://127.0.0.1:8080/) e ingresar la clave emitida durante la instalación. El primer administrador configura el sitio, vincula la cámara, comprueba las zonas y habilita la recepción. El operador puede tomar casos, solicitar la grabación, etiquetar y resolverlos. El auditor tiene acceso de lectura sin video. La consola se puede usar en paralelo.

Estas capturas muestran el panel real con una instalación ficticia, eventos de prueba y servicios simulados.

![Bandeja de escritorio](docs/capturas/escritorio.png)

[Ver bandeja en celular](docs/capturas/celular.png) · [Ver detalle en celular](docs/capturas/detalle.png)

## Qué queremos resolver

Los guardias hoy miran varias cámaras durante horas para detectar unos pocos eventos relevantes. A la vez, la operación de barreras y las autorizaciones de visitantes pueden quedar repartidas entre sistemas y registros separados. AIGuard busca automatizar el monitoreo rutinario y dejar un registro común de alertas, accesos y visitas.

## Alcance

| Módulo | Qué hace | Estado |
| --- | --- | --- |
| Vigilancia | Detecta eventos en cámaras y avisa con evidencia, sin mirar video continuo de forma manual. | API y panel del piloto |
| Barrera remota | Permite a operadores autorizados abrir la barrera y registrar quién lo hizo, cuándo y por qué. | Planificado · P1 |
| Entrada por patente | Lee la patente y consulta si existe una autorización vigente. Una lectura dudosa no abre la barrera. | Planificado · P2 |
| Visitantes | Prerregistro, invitación con vigencia, entrada/salida, búsqueda y revocación de permisos. | Planificado · P1 |

## Primer piloto

Una cámara RTSP y una PC Intel i5 existente, sin comprar una GPU. Frigate detecta una persona en una zona. Un servicio local pasa capturas ordenadas a un modelo liviano y clasifica el evento como **trepando / no trepando / inconcluso**. Se mide latencia y errores con videos de prueba consentidos antes de escalar. Un aviso de vigilancia no abre barreras ni acciona dispositivos.

# AIGuard

Suite de seguridad para monitorear instalaciones, gestionar visitas y operar accesos desde un mismo lugar. **Estado · Backend 0.1 para piloto local.** Falta validar los servicios y el hardware de destino antes de operar en campo.

## Empezar

- [Instalación en la PC del piloto](docs/instalacion.md) con Python o Docker Compose, primer administrador, conexión a Frigate y Ollama, pruebas y recuperación.
- [Plan del frontend](docs/frontend.md) con 41 historias, pantallas, roles, criterios de aceptación y dependencias de la suite.
- [Visión y alcance original](docs/producto-y-piloto.md).

La primera versión incluye API FastAPI, SQLite, recepción de eventos de Frigate, análisis en Ollama con capturas de FFmpeg, bandeja de alertas, toma y resolución por operador, auditoría, etiquetas humanas, métricas y consola de seguimiento. El contrato OpenAPI se sirve en `/openapi.json`. El frontend y la entrega de mensajes externos quedan para las próximas etapas.

Para ejecutar las pruebas en un entorno Python 3.12 con FFmpeg y ffprobe disponibles, instalar `requirements.txt` en un entorno virtual y correr `python -m unittest -v`. No se necesitan cámaras ni credenciales reales.

## Qué queremos resolver

Los guardias hoy miran varias cámaras durante horas para detectar unos pocos eventos relevantes. A la vez, la operación de barreras y las autorizaciones de visitantes pueden quedar repartidas entre sistemas y registros separados. AIGuard busca automatizar el monitoreo rutinario y dejar un registro común de alertas, accesos y visitas.

## Alcance

| Módulo | Qué hace | Estado |
| --- | --- | --- |
| Vigilancia | Detecta eventos en cámaras y avisa con evidencia, sin mirar video continuo de forma manual. | API de piloto |
| Barrera remota | Permite a operadores autorizados abrir la barrera y registrar quién lo hizo, cuándo y por qué. | Planificado · P1 |
| Entrada por patente | Lee la patente y consulta si existe una autorización vigente. Una lectura dudosa no abre la barrera. | Planificado · P2 |
| Visitantes | Prerregistro, invitación con vigencia, entrada/salida, búsqueda y revocación de permisos. | Planificado · P1 |

## Primer piloto

Una cámara RTSP y una PC Intel i5 existente, sin comprar una GPU. Frigate detecta una persona en una zona. Un servicio local pasa capturas ordenadas a un modelo liviano y clasifica el evento como **trepando / no trepando / inconcluso**. Se mide latencia y errores con videos de prueba consentidos antes de escalar. Un aviso de vigilancia no abre barreras ni acciona dispositivos.

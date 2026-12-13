# AIGuard

Suite de seguridad para monitorear instalaciones, gestionar visitas y operar accesos desde un mismo lugar. **Estado: definición y piloto.** No hay una implementación lista para producción.

## Qué queremos resolver

Los guardias hoy miran varias cámaras durante horas para detectar unos pocos eventos relevantes. A la vez, la operación de barreras y las autorizaciones de visitantes pueden quedar repartidas entre sistemas y registros separados. AIGuard busca automatizar el monitoreo rutinario y dejar un registro común de alertas, accesos y visitas.

## Alcance

| Módulo | Qué hace | Estado |
| --- | --- | --- |
| Vigilancia | Detecta eventos en cámaras y avisa con evidencia, sin mirar video continuo de forma manual. | Primer piloto |
| Barrera remota | Permite a operadores autorizados abrir la barrera y registrar quién lo hizo, cuándo y por qué. | Por diseñar |
| Entrada por patente | Lee la patente y consulta si existe una autorización vigente. Una lectura dudosa no abre la barrera. | Por diseñar |
| Visitantes | Prerregistro, invitación con vigencia, entrada/salida, búsqueda y revocación de permisos. | Por diseñar |

## Primer piloto

Una cámara RTSP y una PC Intel i5 existente, sin comprar una GPU. Frigate detecta una persona en una zona; un servicio local pasa capturas ordenadas a un modelo liviano y clasifica el evento como **trepando / no trepando / inconcluso**. Se mide latencia y errores con videos de prueba consentidos antes de escalar. Un aviso de vigilancia no abre barreras ni acciona dispositivos.

[Documento de producto y plan del piloto](docs/producto-y-piloto.md)

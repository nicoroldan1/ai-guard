# AIGuard: visión de producto y piloto

## Problema

Monitorear video en vivo durante horas hace difícil separar actividad habitual de incidentes breves. Enviar todos los streams a un modelo remoto aumenta la exposición de grabaciones y el costo. Además, cuando la operación de barreras y visitantes usa herramientas separadas, reconstruir quién autorizó una entrada y qué pasó alrededor del acceso toma tiempo.

**Objetivo:** detectar y priorizar eventos con evidencia y simplificar la gestión de accesos, sin pedirle a un guardia que mire todas las pantallas ni delegarle a un modelo el control físico.

## Suite propuesta

| Módulo | Primer recorrido | Regla clave |
| --- | --- | --- |
| Vigilancia | Cámara → detección local → revisión de clip → aviso con evidencia. | Una observación de la IA no acciona barreras ni despacha una respuesta física. |
| Barrera remota | Operador autorizado → comando → confirmación del estado real → auditoría. | Permisos por rol y sitio; si no se confirma el estado, no mostrar «abierta». |
| Entrada por patente | Lectura → contraste con autorización vigente para el acceso → acción registrada. | La patente no es prueba de identidad. Una lectura dudosa o sin autorización no abre; se deriva al procedimiento manual. |
| Visitantes | Prerregistro → invitación con vigencia → gestión de ingreso y salida → revocación. | Acceso mínimo a los datos; invitaciones limitadas a su vigencia y al sitio. |
| Operación y auditoría | Historial de avisos, autorizaciones y comandos. | Separar alertas, decisiones de acceso y acciones humanas. Registrar fallas y estados desconocidos. |

El control de accesos deberá conservar los mecanismos locales de seguridad, la operación manual y la salida de emergencia. No se instalará ni se actuará sobre una barrera real durante el piloto de cámaras. No publicar credenciales, grabaciones, configuraciones de sitios ni datos de visitantes.

## P0: vigilancia local con una cámara

1. Usar una PC Intel i5 disponible y una cámara con RTSP local, idealmente H.264. Procesar un stream liviano cercano a 5 fps como punto de partida; conservar solo clips necesarios en esta etapa.
2. Configurar Frigate para seguir personas en una zona próxima al muro. La presencia cerca del muro activa la revisión: no demuestra que haya trepado. Si se detecta un cruce hacia el interior, esa regla puede avisar sin esperar al modelo.
3. Un servicio local selecciona varias capturas en orden. Probar Qwen3‑VL 2B Instruct vía Ollama y emitir «trepando», «no trepando» o «inconcluso», con la observación que justifica la decisión. No descartar silenciosamente los inconclusos ni deducir intenciones.
4. Probar escenas consentidas de día y noche: paso junto al muro, apoyo, ascenso y visibilidad parcial. Medir omisiones, falsas alarmas, proporción de inconclusos, latencia extremo a extremo y carga del equipo. Acordar umbrales antes de evaluar.
5. Probar pérdida de red y caída del modelo. Verificar que la grabación y detección locales sigan activas cuando corresponda. Registrar demoras del aviso remoto por separado.

## Escalado y alternativas

- Aumentar cámaras por etapas. Probar con 16 activas y 10 clips en ráfaga como ensayo de carga, no como capacidad prometida. Medir demora del último clip y degradación de detección. Controlar la concurrencia para que Frigate tenga prioridad.
- No hace falta comprar NVIDIA para el piloto de una cámara; para 16, evaluar GPU dedicada solo después de medir. Reusar el grabador existente si alcanza y evita duplicar almacenamiento.
- Contrastar, si hiciera falta, con GPT‑5.4 mini a partir de capturas o GPT‑6.3 Astra con MP4 mediante Responses. Esta alternativa usa solo clips autorizados para la prueba; no implica subir video continuo ni elegir un proveedor.
- Después de validar vigilancia, definir el flujo seguro y los requisitos del controlador de barrera y, por separado, validar visitantes y patentes. Mantener revisión y salida manual para casos dudosos.

## Pendientes

Inventario de cámaras y grabador, CPU/RAM disponible, canal de avisos, objetivos de latencia y falsas alertas, política de retención, roles de operación, hardware y requisitos de instalación de accesos. No hay rendimiento, hardware final ni costo recurrente validados.

## Fuentes técnicas

- [Configuración de cámaras en Frigate](https://docs.frigate.video/frigate/camera_setup/) y [zonas](https://docs.frigate.video/configuration/zones/).
- [Detectores Frigate](https://docs.frigate.video/configuration/object_detectors/).
- [Qwen3-VL 2B Instruct en Ollama](https://ollama.com/library/qwen3-vl%3A2b-instruct).
- [Análisis de video con Responses API](https://developers.openai.com/api/docs/guides/tools-video-understanding).

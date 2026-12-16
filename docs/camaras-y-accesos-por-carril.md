# AIGuard: cámaras, alertas y accesos por carril

**Alcance:** diseño técnico y plan de validación. El panel local 0.2 recibe eventos de Frigate y analiza capturas con Ollama; no está validado con el hardware de destino. La demo usa datos ficticios. No conectar cámaras ni accionar una barrera real en esta etapa.

## Configuración del barrio

- **Sitio → acceso → carril.** Cada carril define sentido (entrada/salida), uso (residentes/visitas/mixto), cámara(s), controlador, zonas, horario y política de acceso. Se pueden asignar cámaras distintas al vivo, a la lectura de patentes y a la vista del brazo. Un evento se vincula a un solo carril; no inferir el sentido por el texto de la patente.
- **Seguridad:** operadores autorizados ven vivo, clips y alertas de su sitio, y pueden solicitar apertura manual en los carriles habilitados. El administrador configura equipos, reglas, permisos y roles. El auditor consulta registros según su rol; sin video por defecto.
- **Residentes:** administran sus vehículos e invitaciones con vigencia, acceso permitido y revocación. Reciben avisos de sus propias visitas; no tienen acceso a cámaras ni apertura general. Separar la ventana autorizada de los horarios de entrada/salida efectivamente observados. Mantener alternativa manual si no se lee patente.
- Mantener autorización por sitio y carril en el servidor, una bitácora de actor, motivo, resultado y hora, y retención mínima para videos y patentes. Registrar estados desconocidos en vez de convertirlos en éxito. No exponer credenciales de cámaras ni puertos de control a internet.

## Vivo y alertas inteligentes

1. **Vivo local:** cámara IP o grabador con RTSP, preferentemente H.264, → Frigate/go2rtc → panel autenticado. MSE o WebRTC según compatibilidad; mostrar estado conectado, sin señal o desactualizado, con hora del último dato. Una webcam USB puede servir en banco de pruebas si la computadora puede capturarla y exponer un flujo local compatible; no es un reemplazo garantizado para una cámara exterior. Para múltiples cámaras, usar un flujo liviano en la grilla y mejor calidad en la vista individual.
2. **Reglas configurables:** cámara, zona, horario, tipo de evento, destinatarios autorizados, pausa y agrupación de repetidos. Frigate detecta/traza; la presencia cerca del muro dispara revisión, no prueba que alguien trepó. Un cruce observado puede generar su propio aviso sin esperar al modelo.
3. **Interpretación:** capturas en orden → Qwen3-VL 2B Instruct por Ollama como primer candidato local en CPU, todavía sin benchmark en la i5. Resultado: trepa / no trepa / inconcluso; registrar evidencia y evitar inferir identidad o intención. Si cae el modelo, el vivo y la grabación no deberían frenarse.
4. **Comparación en nube, no requisito:** Gemini Decision 2 acepta video y Google publica un nivel gratuito de prototipado, sujeto a cuota; anuncia USD 0,10 por millón de tokens de entrada en el nivel pago, sin tarifa de salida. No es una alternativa para instalar en la PC. Comparar contra el modelo local con escenas ficticias o material autorizado específicamente para ese fin; **no subir grabaciones del barrio al nivel gratuito**. La IA de vigilancia nunca abre ni cierra el portón.

## Lectura de patentes

- Primero probar **LPR nativo de Frigate**. Detecta la placa y hace OCR local sin requerir Frigate+; tras descargar los modelos puede trabajar sin internet. Frigate entrega la lectura; **AIGuard** verifica el permiso por carril, sentido, horario y vigencia.
- Empezar con la cámara IP existente si la patente se ve nítida de frente/de noche y en movimiento. Si falla por ángulo, distancia, reflejos o luces, ajustar ubicación o evaluar cámara dedicada de carril. Una webcam puede servir para probar con placas ficticias, no para prometer precisión en campo.
- Validar con patentes argentinas de formatos aplicables, caracteres parecidos, lluvia/noche, reflejos, oclusiones y más de un auto. Normalizar solo separadores y mayúsculas; no usar equivalencias de caracteres ni coincidencia aproximada para autorizar aperturas. Patente incompleta, dudosa, no autorizada o permiso revocado/vencido: no abrir automáticamente; derivar al procedimiento manual. La patente no acredita la identidad de una persona.

## Actuar y confirmar el estado

| Alternativa | Cuándo sirve | Límite |
| --- | --- | --- |
| Interfaz oficial del controlador por red local | Si brinda comando de apertura y estado documentados | Requiere confirmar modelo, permisos y protocolo con el fabricante |
| Módulo de E/S con relé de contacto seco | Si la placa admite entrada de pulsador; el relé genera un pulso y no alimenta el motor | El acuse del relé no demuestra movimiento. Usar un módulo apto y un instalador |
| Relé Wi-Fi local, por ejemplo Shelly Plus 1 o Sonoff MINI-D (contacto seco documentado; validar integración local y pulso) | Piloto, si la entrada es compatible y permite funcionamiento local y pulso breve | No cualquier interruptor Wi-Fi sirve. Preferir Ethernet en producción. Verificar que al volver la energía no emita un pulso |
| Cámara fija o webcam mirando el brazo | Evidencia secundaria de abierto/cerrado; una vista lateral y estable simplifica el piloto | Oclusión, oscuridad o video viejo → desconocido. Nunca usar video para decidir si es seguro cerrar |
| Señal de estado del controlador o sensor de posición | Confirmación de posición física | No confirma que el vehículo pasó; para eso hace falta una detección de paso independiente |

Secuencia: permiso manual o automatizado válido → orden única con vencimiento → acuse del controlador/módulo → confirmación de posición → detección de paso si está disponible. Una orden vencida o un estado incierto no se debe reintentar automáticamente ni marcar como entrada. Conservar el cierre, fotocélulas, lazos, paro, operación manual y salida de emergencia bajo el controlador y sus protecciones. La instalación se valida con el fabricante o instalador habilitado; no se interviene el circuito del motor.

## Plan de validación

1. **Una cámara**, i5 y Frigate: comprobar vivo en escritorio/teléfono, pérdida de señal visible, grabación mientras se cuelga el análisis y reconexión sin datos falsamente vigentes.
2. **Una regla de vigilancia**: armar casos diurnos/nocturnos con escena positiva, negativa y ambigua; repetir los mismos casos para comparar local y nube. Medir omisiones, falsas alertas por hora, latencia (mediana y p95), casos inconclusos y carga de la máquina.
3. **Un carril con barrera simulada**: residente, visita dentro/fuera de franja, patente parecida, revocación, duplicado, apertura manual, controlador sin respuesta y cámara tapada. Probar que comando, posición y paso son independientes. Probar entrada/salida simultáneas y aislamiento entre carriles antes de conectar hardware.
4. Solicitar marca/modelo del controlador, cámara y grabador, y confirmar RTSP, entrada de apertura, salida de estado, detección de paso y red. Validar en campo con el instalador. Escalar a 16 cámaras y prueba de ráfaga de 10 clips solo después de medir; no comprar GPU por adelantado.

## Fuentes

- [Frigate: vista en vivo](https://docs.frigate.video/configuration/live/) y [lectura de patentes](https://docs.frigate.video/configuration/license_plate_recognition/).
- [Qwen3-VL 2B Instruct](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF) y [Gemini Decision 2: precios y tratamiento de datos](https://aistudio.google.com/docs/pricing#gemini-decision-2).
- [Axis: alternativas de conexión de barrera](https://help.axis.com/en-us/axis-license-plate-verifier) y [Shelly Plus 1: ficha técnica](https://kb.shelly.cloud/knowledge-base/shelly-plus-1) y [Sonoff MINI-D: manual](https://support.sonoff.tech/mini-d-usermanual/).

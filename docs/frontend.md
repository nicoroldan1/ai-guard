# AIGuard · Plan de frontend e historias de usuario

**Resultado del primer lanzamiento**. Un administrador puede preparar una instalación y comprobarla. Dos operadores pueden gestionar una misma bandeja sin pisarse. Una persona autorizada puede investigar cómo se llegó a una decisión. El éxito se demuestra con un evento autorizado desde la cámara hasta el cierre y su auditoría.

## Estado en 0.2

Las entregas 1 a 3 se implementaron en [el cliente local](../aiguard/ui/) sobre FastAPI. El panel usa rutas con `#/` para conservar una sola raíz de servidor. Administración y evaluación se abren desde el menú, con las rutas `#/sitio`, `#/camaras`, `#/equipo`, `#/piloto` y `#/auditoria`. El primer ingreso siempre valida la clave. La sesión se mantiene en memoria y se pierde al recargar.

La prueba de navegador se ejecuta con Python 3.12, Playwright para Python, Chromium y FFmpeg con libx264. Utiliza una base temporal y adaptadores de prueba. Para correrla junto al resto de la suite, apuntar la variable al ejecutable de Chromium instalado.

```bash
python -m pip install playwright
AIGUARD_TEST_BROWSER=/usr/bin/chromium python -m unittest -v
```

Sin esa variable se omiten las pruebas de navegador. Si cambia el contrato de FastAPI, regenerar los [tipos](../types/api.d.ts) con `PYTHONPATH=. python types/generate.py`. Las pruebas de campo de [la guía de instalación](instalacion.md) siguen pendientes.

## Mapa de producto

| Área | Pantallas y ruta propuesta | Acción principal | Quién entra |
| --- | --- | --- | --- |
| Bienvenida | `/ingreso`, `/inicio` | Ingresar y continuar la puesta en marcha | Todos, configuración solo admin |
| Operación | `/alertas`, `/alertas/:id` | Tomar y resolver | Operador y admin. Auditor solo lectura sin video |
| Historial | `/eventos`, `/eventos/:id` | Buscar evidencia y etiquetar | Todos, con acciones por rol |
| Estado | `/estado` | Entender qué componente requiere atención | Todos |
| Administración | `/ajustes/sitio`, `/ajustes/camaras`, `/ajustes/equipo` | Configurar, probar y habilitar | Admin |
| Evaluación | `/piloto`, `/auditoria` | Revisar calidad y decisiones | Admin y auditor |
| Visitas y accesos | `/visitas`, `/accesos`, `/vehiculos` | Gestionar autorizaciones | P1 y P2, sujetos a permisos específicos |

**Navegación**. En escritorio, lateral con sitio, Alertas con contador, Eventos y Estado. Debajo, Administración y Evaluación según rol. En celular, barra inferior con Alertas, Eventos, Estado y Más. El ingreso de un operador lleva directamente a Alertas. El de un administrador sin sitio lleva al asistente. No mostrar módulos aún sin implementar ni controles que el usuario no pueda accionar.

**Prioridad visual**. En escritorio, lista a la izquierda y detalle a la derecha. En celular, abrir el detalle como página y conservar filtros y posición al volver. Una fila muestra hora local, cámara, hecho observado, estado y responsable. Primero los avisos de interior sin tomar, después los demás sin tomar y en una vista secundaria los que están en gestión. Dentro de cada grupo ordenar por mayor espera. El video se carga bajo demanda. Evitar reproducción automática, mosaicos de video continuo y atribuciones de intención.

## Secuencia de construcción

| Entrega | Incluye | Se demuestra cuando |
| --- | --- | --- |
| 1 · Acceso y alta | A01–A07 | Un instalador parte de cero, detecta una zona mal escrita y habilita la cámara correcta |
| 2 · Turno de vigilancia | O01–O09 | Dos operadores resuelven una alerta, incluso si falla el modelo o falta evidencia |
| 3 · Administración y validación | G01–G08 | El administrador rota responsables y el auditor reconstruye el caso sin abrir el video |
| 4 · Preparación para sitios reales | R01–R05 | Hay sesiones, cobertura medible, permisos por sitio y entrega confirmada de avisos |
| 5 · Visitas y barreras en laboratorio | V01–V05, B01–B04 | Una visita se registra sin asumir que el acceso físico se abrió |
| 6 · Patentes | P01–P03 | Se validan lecturas autorizadas y derivaciones manuales con hardware de ensayo |

Las primeras tres entregas consumen la API `/v1` actual. El resto necesita nuevos contratos y pruebas. Cada historia tiene una condición de aceptación y su dependencia. Los nombres de las pantallas pueden cambiar sin modificar el contrato.

## 1. Acceso y onboarding

| ID | Historia de usuario | Criterios de aceptación | API actual |
| --- | --- | --- | --- |
| A01 | Como operador quiero entrar con mi clave para acceder a mi turno. | Campo oculto con opción de mostrar. Validar antes de navegar. Ante 401 limpiar la clave y ofrecer reintento. Distinguir servidor inaccesible. | GET me |
| A02 | Como administrador quiero retomar el alta después de interrumpirla. | Releer sitio y cámaras al volver. Sin sitio, comenzar en datos básicos. Con cámara pausada, continuar en conexión. Con una habilitada, ir a operación. | GET site, cameras, status |
| A03 | Como administrador quiero definir el sitio, la hora local y la conservación del historial. | Proponer Buenos Aires y 7 días. Validar zona IANA y rango 1–30. Explicar el efecto sobre historial y distinguir la retención del grabador. | PUT site |
| A04 | Como instalador quiero identificar una cámara y dos zonas para vincularlas con Frigate. | Pedir identificador, nombre visible, zona del muro y zona interior. Guardar pausada. Rechazar zonas iguales. No pedir datos RTSP. | PUT cameras/{name} |
| A05 | Como instalador quiero comprobar la conexión antes de activar. | Mostrar por separado conexión, existencia, zonas, grabación y modelo. Distinguir modelo ausente de servicio caído. Permitir corregir y volver a probar. | GET checks |
| A06 | Como administrador quiero iniciar el piloto de forma deliberada. | Mostrar resumen de configuración. Habilitar con acción explícita. Verificar la operación mediante un evento autorizado. Ofrecer volver a configuración si no llega. | PUT cameras/{name}, GET status, events |
| A07 | Como usuario quiero salir del equipo compartido sin dejar mis datos visibles. | Borrar credencial en memoria, consultas, historial de navegación privado de la aplicación y objetos de video. Volver a ingreso. Explicar que la clave sigue vigente. | Local al cliente |

**Recorrido de prueba**. Ingresar → nombrar sitio → vincular cámara pausada → comprobar servicios → habilitar → esperar evento → abrir primera alerta. El paso de prueba no crea una alerta ficticia. Si el sistema aún no recibió eventos, mostrar “Esperando el primer evento” y el último contacto con Frigate.

## 2. Turno de vigilancia

| ID | Historia de usuario | Criterios de aceptación | API actual |
| --- | --- | --- | --- |
| O01 | Como operador quiero distinguir si hay trabajo pendiente o se perdió la conexión. | Mostrar “Sin alertas pendientes” solo con datos recientes. Sin cámara, ofrecer contacto con administración. Ante una falla mantener último dato con hora y advertencia. | GET status, events?state=open |
| O02 | Como operador quiero recibir novedades sin perder el caso que estoy viendo. | Actualizar cada 3 s sin superponer solicitudes. Distinguir alerta nueva por ID y hora de aviso. Actualizar la fila existente si cambia el análisis. No desplazar el foco. | GET events, events/{id} |
| O03 | Como operador quiero saber qué pasó y qué tan concluyente fue. | Separar “Persona en zona interior”, “Posible ascenso”, “No se observa ascenso” y “Revisión necesaria”. Conservar visible el hecho de interior frente a un resultado negativo del modelo. | GET events/{id} |
| O04 | Como operador quiero tomar un aviso y evitar trabajo duplicado. | Esperar respuesta antes de mostrar “A mi cargo”. Si otro lo tomó, actualizar ante 409 y mostrar responsable por ID. Soportar cambio de turno. | POST events/{id}/take y /release |
| O05 | Como operador quiero ver el clip solo al solicitarlo. | Pedirlo con credencial, reproducir en memoria y liberar al cerrar. Si 410, informar evidencia no disponible. Si 502, permitir reintento. Conservar información y opción de registrar incertidumbre. | GET events/{id}/clip |
| O06 | Como operador quiero resolver mi alerta sin perder una actualización. | Solo responsable, evento terminado y análisis pendiente resuelto. Elegir relevante, falso aviso o incierto, sin selección inicial. En conflicto actualizar. Si vuelve por evidencia de interior, mostrarla de nuevo. | POST events/{id}/close |
| O07 | Como revisor quiero etiquetar lo que veo sin modificar la respuesta del modelo. | Permitir ascenso, sin ascenso o inconcluso aun en eventos sin alerta. Mostrar etiqueta y autor separados del resultado de IA y la resolución operativa. Advertir antes de reemplazar. | PUT events/{id}/label |
| O08 | Como operador quiero consultar anteriores y comprobar posibles omisiones. | Filtrar por cámara y estado, cargar más por cursor y conservar filtros al volver. Incluir eventos sin alerta. Indicar que una escena ausente requiere revisar el grabador. | GET events?camera=…&state=…&before=… |
| O09 | Como responsable del turno quiero seguir trabajando durante una caída parcial. | Separar análisis demorado, sin clip, modelo caído, ventana llena y ausencia de conexión. Mostrar cola, último intento y último éxito. Mantener visibles avisos ya recibidos. | GET status, events/{id} |

### Estados de un caso

```mermaid
flowchart TD
    E["Evento recibido"] --> I{"Zona interior"}
    I -->|Sí| A["Alerta sin tomar"]
    I -->|No| M["Análisis de muro"]
    M -->|Sin ascenso| H["Historial sin aviso"]
    M -->|Ascenso o duda| A
    H -->|Nuevo dato de interior| A
    A --> T["En gestión"]
    T -->|Liberar| A
    T -->|Resolver| C["Cerrada"]
    C -->|Primera observación interior tardía| A
```

Si aparecen ambas zonas, el aviso interior es inmediato al recibirlo y el análisis de muro sigue en paralelo. La toma no espera al análisis. Para el cierre se necesita el fin del evento o el agotamiento de los intentos ante la ausencia de fin. Un registro sin aviso puede estar pendiente de análisis, finalizado sin ascenso o en curso. Leer `ended`, `wall`, `result` e `issue` juntos.

## 3. Administración, auditoría y aprendizaje

| ID | Historia de usuario | Criterios de aceptación | API actual |
| --- | --- | --- | --- |
| G01 | Como administrador quiero actualizar la configuración sin perder registros por error. | Antes de acortar el plazo, mostrar alcance, nueva fecha de corte y confirmación específica. Volver a consultar tras guardar. | GET y PUT site |
| G02 | Como administrador quiero pausar una cámara para corregir una zona. | Mostrar si está activa. Pausar, editar, comprobar y reactivar. Aclarar que se pausa la recepción local y que Frigate sigue independiente. Si 409, volver a consultar. | GET cameras, PUT cameras/{name}, GET checks |
| G03 | Como administrador quiero otorgar acceso individual con privilegios mínimos. | Mostrar matriz de permisos. Sugerir operador. Validar alias único y revelar la clave solo tras éxito. Nunca enviarla a analítica. | GET y POST users |
| G04 | Como administrador quiero dar de baja a alguien al finalizar su función. | Confirmar nombre y efecto en casos tomados. Impedir baja propia y de la cuenta raíz. Validar que la persona queda inactiva y sus casos disponibles. | DELETE users/{uid}, GET users |
| G05 | Como administrador quiero recuperar un caso si terminó el turno del responsable. | Ver ID y hora de toma, liberar sin cerrar y permitir que el siguiente operador lo tome. | POST events/{id}/release |
| G06 | Como auditor quiero distinguir los hechos del sistema de las decisiones del equipo. | Mostrar fecha, actor, acción y objeto. Cargar páginas sin duplicar. Separar recepción, análisis, intento de ver clip, toma, cierre y reapertura. Sin acceso al archivo. | GET audit?before=… |
| G07 | Como responsable del piloto quiero medir calidad sin presentar certezas falsas. | Mostrar totales recibidos, analizados, etiquetados, inconclusos, discrepancias, falsos avisos y demoras promedio. Usar “Sin datos” para promedios nulos. No calcular precisión global a partir de la muestra parcial. | GET metrics |
| G08 | Como administrador quiero diagnosticar si una integración falló o aún no fue probada. | Distinguir último contacto, último éxito, prueba de configuración y primer evento real. Un servicio sin registro se muestra “Sin comprobar”. | GET checks y status |

## Contrato para construir el cliente P0

- Generar tipos a partir de `/openapi.json`. Usar `Authorization: Bearer <clave>` solo en encabezado. Mantener la clave del piloto en memoria. La interfaz y la API se sirven desde el mismo origen en FastAPI. La API no habilita CORS abierto. Sin SDK de terceros ni caché persistente para eventos o clips.
- `admin` administra, opera y audita. `operator` puede leer sitio, cámaras, estado y eventos, ver evidencia, tomar, liberar lo propio, resolver y etiquetar. `auditor` puede leer esos metadatos, métricas y auditoría, sin video ni escrituras. El servidor comprueba permisos en cada solicitud.
- Usar segundos Unix multiplicados por 1000 para fechas JavaScript. Representar con la zona del sitio y mostrar fecha completa al cruzar medianoche. `started` corresponde a Frigate, `received` a la entrada local, `alert_at` al aviso en bandeja y `taken_at` a la toma. Ninguno implica entrega por un canal externo.
- `state` acepta `open`, `taken`, `closed` y `unalerted`. `result` y `truth` aceptan `climbing`, `not_climbing` e `inconclusive` o quedan nulos. `disposition` acepta `relevant`, `false_alert` o `uncertain`. Enviar solo los campos del esquema. Las actualizaciones PUT de cámara requieren el objeto completo, incluido `enabled`.
- Las listas están ordenadas por ID descendente, hasta 100 por página. Usar `before` con el menor ID de la última página. Actualizar las páginas de abiertos y tomados para detectar cambios de estado en eventos viejos. Al perder conectividad, reintentar con espera creciente hasta 30 s. Al volver, releer antes de repetir una acción.
- Tratamiento común de errores. 401 vuelve a ingreso, 403 oculta acción y avisa, 404 actualiza el listado, 409 relee el caso, 410 retira la reproducción, 422 asocia `fields[].path` al formulario y 502 informa falla de evidencia. Tras un timeout de escritura, consultar estado antes de repetir. Renderizar texto recibido como texto plano.
- Preparar componentes compartidos para estado de conexión, indicador de zona, fila de alerta, línea de tiempo, reproductor privado, permisos y confirmación de cambios sensibles. Incluir estados vacío, carga, datos parciales, error, desconectado y sin permiso. Navegación por teclado, foco visible, avisos accesibles, botones táctiles de al menos 44 px y texto además del color.

## 4. Preparación para sitios reales · Backend pendiente

| ID | Historia de usuario | Aceptación y dependencia |
| --- | --- | --- |
| R01 | Como operador quiero iniciar y finalizar mi sesión de turno. | Sesiones individuales con vencimiento e invalidación, recuperación y bloqueo por inactividad. Probar cierre en un dispositivo compartido. |
| R02 | Como administrador quiero separar instalaciones y funciones. | Selector de sitio solo con membresías válidas. Verificar aislamiento de búsquedas, clips, exportaciones, notificaciones y escrituras en servidor. Permisos específicos para acceso físico. |
| R03 | Como supervisor quiero avisar a un responsable aunque no tenga el panel abierto. | Definir canal, destinatarios, horario, reintentos y escalamiento. Probar acuse, falla y duplicados. El mensaje externo solo enlaza a un caso autenticado. |
| R04 | Como encargado técnico quiero detectar huecos de cobertura. | Agregar estado por cámara, conciliación por cursor tras cortes, monitoreo de disco y cola, latencias p95 y comparación contra escenas de referencia ausentes. Probar recuperación con más de 100 eventos. |
| R05 | Como auditor quiero rastrear cambios y proteger los registros. | Historial por entidad con valores anteriores y nuevos, acceso mínimo, retención acordada y registros protegidos contra alteración. Validar respaldo y restauración. |

## 5. Visitantes y barreras · P1 en entorno de pruebas

Diseñar contratos separados para invitaciones, visitas, permisos y comandos. Una entrada registrada, una autorización y una confirmación física son hechos distintos. Exigir R01, R02 y R05 antes de conectar dispositivos.

| ID | Historia de usuario | Criterio de aceptación |
| --- | --- | --- |
| V01 | Como anfitrión quiero prerregistrar una visita. | Elegir sitio, acceso, anfitrión, datos mínimos y vigencia válida. Prevenir duplicados y confirmar el resumen. |
| V02 | Como anfitrión quiero entregar una invitación temporal. | Enlace opaco con vencimiento, revocable y sin datos personales en la URL. Mostrar vigencia y estado. |
| V03 | Como recepción quiero validar una llegada. | Buscar solo en el sitio autorizado. Diferenciar vigente, vencida, revocada, ya usada o fuera de horario. Registrar entrada una sola vez ante doble clic. |
| V04 | Como recepción quiero registrar la salida y consultar quién sigue dentro. | Solo cerrar una visita activa. Guardar hora y responsable. Una segunda salida conserva la primera. |
| V05 | Como administrador quiero revocar una invitación y revisar el historial. | Bloquear futuros ingresos, mantener trazabilidad y distinguir una visita ya iniciada. Aplicar vencimiento de datos personales. |
| B01 | Como operador habilitado quiero consultar el estado informado de un acceso. | Nombre inequívoco del acceso, hora de última señal y estado abierto, cerrado, en movimiento o desconocido. Señal vencida pasa a desconocido. |
| B02 | Como operador habilitado quiero solicitar una apertura justificada. | Mostrar sitio y acceso, validar permiso vigente y motivo, confirmar y emitir un único comando con ID. El acuse del servidor solo indica solicitud recibida. |
| B03 | Como operador quiero saber si se completó la acción. | Mostrar “Abierta” solo con confirmación física vigente. Ante timeout mostrar “Sin confirmar”, conservar el procedimiento manual y evitar reenvío automático. |
| B04 | Como supervisor quiero reconstruir una operación de barrera. | Correlacionar actor, motivo, autorización, comando, respuesta, señal física y falla. Ensayar desconexión, doble envío y rechazo en banco de pruebas. |

## 6. Vehículos y patentes · P2, sujeto a validación de campo

| ID | Historia de usuario | Criterio de aceptación |
| --- | --- | --- |
| P01 | Como administrador quiero asociar una patente a un permiso de acceso. | Validar formato, sitio, acceso, horario y vigencia. Detectar superposición, permitir revocación y auditar cambios. |
| P02 | Como operador quiero revisar lecturas inciertas. | Presentar lectura y motivo de derivación. Ambigüedad, datos vencidos, falta de permiso o controlador desconectado derivan a revisión manual. |
| P03 | Como supervisor quiero habilitar automatización de manera gradual. | Empezar con comparación sin actuación. Validar umbrales, vigencias y confirmación física en laboratorio antes de autorizar cualquier acción real. Registrar la autorización por separado. |

La patente por sí sola no acredita identidad. Ningún resultado del modelo de vigilancia puede iniciar una apertura. Conservar la operación manual, el controlador homologado y las salidas de emergencia.

## Criterio de salida del frontend P0

Probar en escritorio y celular con los tres roles. Ejecutar un alta incompleta, un cambio de zona, una caída de Frigate, otra del modelo, un clip ausente, dos tomas simultáneas, una etiqueta sobre un evento sin aviso y una revocación durante el turno. Verificar que no queden claves ni videos en caché, historial, consola o telemetría. Registrar resultados con datos sintéticos o consentidos y contrastarlos con la [prueba de campo](instalacion.md).

# AIGuard 0.2 · Instalación en la PC del piloto

**Objetivo de aceptación**. En una PC dedicada, ver un evento de prueba autorizado en la bandeja, acceder a su evidencia, tomarlo, cerrarlo y reconstruir la intervención después de reiniciar. Usar un sitio por instancia y un único proceso de API. La primera prueba requiere una sola cámara.

## Elegir el entorno

La ruta nativa usa Python 3.12, FFmpeg con ffprobe, base de zonas horarias IANA, Frigate y Ollama sobre el mismo equipo. Los comandos usan Bash en Linux. En Windows se puede usar una distribución Linux con esas dependencias o Docker con contenedores Linux. Verificar el acceso al hardware en el equipo elegido. No hace falta instalar nada en el equipo desde el que se lee esta guía.

La cámara se configura en [Frigate](https://docs.frigate.video/frigate/camera_setup/). Confirmar primero video, detección de personas y grabación. Definir dos [zonas distintas](https://docs.frigate.video/configuration/zones/). Anotar los identificadores técnicos, respetando mayúsculas. Habilitar grabación y comprobar que el evento terminado permite obtener su MP4. Usar personas que acepten participar. Mantener el procedimiento habitual de supervisión durante todo el piloto.

### Ruta A · Nativa

En una terminal del equipo de destino, desde la raíz del repositorio, ejecutar lo siguiente.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
ffmpeg -version
ffprobe -version
python -m unittest -v
python -m aiguard.db bootstrap
```

Guardar la clave que imprime el último comando en un gestor de contraseñas. Es de uso individual. AIGuard guarda su huella y la muestra una sola vez. Evitar consolas grabadas y logs de automatización. La inicialización se rechaza si ya existe el administrador.

Frigate debe responder en `127.0.0.1:5000` y Ollama en `127.0.0.1:11434`. Restringir esos puertos al host y usar un equipo de confianza. Descargar [el modelo local](https://ollama.com/library/qwen3-vl:2b-instruct) una vez, sin material de prueba. Habilitar el modo local de Ollama y verificar el funcionamiento sin internet.

```bash
ollama pull qwen3-vl:2b-instruct
python -m uvicorn aiguard.api:app --host 127.0.0.1 --port 8080 --no-access-log --no-proxy-headers
```

Dejar el servicio corriendo. Opcionalmente, en una segunda terminal, con el mismo entorno virtual, ejecutar `python -m aiguard.watch` para seguir alertas sin tomar. Pide la clave de forma oculta. Cada tres segundos informa cambios de bandeja y fallas. El sonido depende de la terminal. El monitoreo deja de verse al cerrar la consola. Para un equipo permanente, configurar el arranque nativo con un usuario dedicado, directorio de trabajo fijo y reinicio ante fallas, o usar la ruta B.

### Ruta B · Docker Compose

El archivo incluye la API y un perfil opcional de Ollama. Frigate permanece independiente para conservar su configuración, grabaciones y dispositivos. Requiere Docker con Compose v2. Revisar y fijar la versión de la imagen de Ollama validada en destino antes de congelar el piloto.

```bash
docker compose --profile model config --quiet
docker compose --profile model up -d --build
docker compose exec api python -m aiguard.db bootstrap
docker compose exec ollama ollama pull qwen3-vl:2b-instruct
docker compose ps
```

Conectar el contenedor de Frigate existente a la red privada del proyecto. Reemplazar el nombre por el del contenedor real. Incluir esa red y el alias en el Compose de Frigate para que sobrevivan a su recreación.

```bash
docker network connect --alias frigate aiguard-local NOMBRE_CONTENEDOR_FRIGATE
docker compose exec api python -m aiguard.watch
```

Si ya se usa Ollama en otro contenedor, omitir `--profile model` y la descarga dentro del servicio opcional. Conectarlo a la misma red con alias `ollama` y verificar el modelo. La API utiliza únicamente `frigate:5000` y `ollama:11434` en esa red. Reservarla para los procesos de confianza. La publicación de la API se limita a `127.0.0.1:8080`. Tras descargar el modelo, restringir el tráfico saliente del equipo según la política local. La descarga necesita internet, el análisis funciona por la red local. La API usa el volumen `db` y los archivos de trabajo se procesan en un directorio temporal en memoria.

### Consultar desde otra computadora

Con SSH ya habilitado para un administrador autorizado, usar un túnel privado hacia la PC destino. Reemplazar el usuario y el nombre del equipo.

```bash
ssh -N -L 127.0.0.1:8080:127.0.0.1:8080 usuario@equipo-del-piloto
```

Los ejemplos siguientes funcionan tanto en la PC destino como en la terminal con el túnel. No abrir puertos del router ni publicar Frigate, Ollama, la API o las grabaciones en internet.

## Primera puesta en marcha desde el panel

1. Con el servidor en marcha, abrir [AIGuard](http://127.0.0.1:8080/) en la PC de destino o mediante el túnel privado. Usar un navegador actualizado. El panel viene con la API y no requiere instalar Node.
2. Ingresar con la clave de administrador emitida por `bootstrap`. Registrar nombre, zona horaria y retención. Guardar el sitio permite continuar el alta en otro momento.
3. Vincular la primera cámara con su identificador de Frigate, nombre visible y zonas de muro e interior. Corregir los avisos de conexión y guardar hasta que pase la comprobación. Habilitar explícitamente y verificar un evento consentido en **Eventos**.
4. Desde **Equipo**, crear un acceso individual por operador y por auditor. Guardar cada clave en el momento de crearla. En celular se llega por **Más**.
5. Como operador, entrar en **Alertas**, tomar un caso, ver la grabación, etiquetar la observación y registrar la resolución. Si cambia el turno, liberar el caso. Verificar la actividad en **Auditoría** con una cuenta autorizada.
6. Cerrar sesión al salir del puesto. Recargar la pestaña también requiere volver a ingresar. Las claves son revocables y no vencen automáticamente en esta versión. Si se pierde conexión, el panel conserva los últimos datos disponibles y avisa que están desactualizados. Aplicar el procedimiento de supervisión manual durante la interrupción.

## Alternativa por API para instalaciones técnicas

Ejemplo con nombres ficticios. Sustituir `camara_prueba`, `muro` e `interior` por los identificadores exactos de Frigate. No incluir URL de video, claves RTSP ni datos personales. La función evita poner la clave en la línea de comandos de curl.

```bash
curl -fsS http://127.0.0.1:8080/health
read -rsp 'Clave de AIGuard: ' AIGUARD_TOKEN
echo
aiguard_api() {
  local ruta="$1"
  shift
  printf 'Authorization: Bearer %s\n' "$AIGUARD_TOKEN" |
    curl -sS --fail-with-body -H @- -H 'Content-Type: application/json' "http://127.0.0.1:8080/v1/$ruta" "$@"
  echo
}
aiguard_api me
aiguard_api site -X PUT -d '{"name":"Piloto","timezone":"America/Argentina/Buenos_Aires","retention_days":7}'
aiguard_api cameras/camara_prueba -X PUT -d '{"title":"Prueba","wall":"muro","inside":"interior","enabled":false}'
aiguard_api checks
```

Esperar `ok` en ambos servicios y `true` en los cuatro controles de cámara. La prueba lee configuración y presencia del modelo. Validar el video y el análisis con una escena real autorizada. Ante un error, verificar nombres de zona, grabación, nombres de red y que los servicios se vean desde el proceso de API. No copiar la configuración de Frigate a un ticket público.

```bash
aiguard_api cameras/camara_prueba -X PUT -d '{"title":"Prueba","wall":"muro","inside":"interior","enabled":true}'
aiguard_api users -X POST -d '{"name":"turno_01","role":"operator"}'
aiguard_api status
aiguard_api 'events?state=open'
```

Entregar la clave emitida por canal privado al operador. Cambiar la variable con `read -rsp 'Clave del operador: ' AIGUARD_TOKEN`. Usar un ID realmente abierto en lugar de 1. La resolución del aviso y la etiqueta de lo observado se registran por separado.

```bash
aiguard_api events/1/take -X POST
aiguard_api events/1
aiguard_api events/1/label -X PUT -d '{"truth":"inconclusive"}'
aiguard_api events/1/close -X POST -d '{"disposition":"uncertain"}'
unset AIGUARD_TOKEN
```

El endpoint `GET /v1/events/{id}/clip` requiere el mismo encabezado. Consumir como video privado en memoria. Para errores y estados ver el [plan del cliente](frontend.md). El contrato se obtiene con `curl -fsS http://127.0.0.1:8080/openapi.json`.

## Operación y recuperación

- **Identidad**. Los tokens del piloto duran hasta la revocación. El usuario raíz se rota desde la PC con `python -m aiguard.db rotate-admin`. En Docker anteponer `docker compose exec api`. Para otro usuario, revocar por ID y generar una cuenta nueva con otro alias. La revocación libera sus alertas pendientes. Usar alias únicos, nunca una clave compartida.
- **Respaldo**. Usar `python -m aiguard.db backup --out /ruta/privada/copia.db`. En Docker usar `docker compose exec api python -m aiguard.db backup --out /data/copia.db` y `docker compose cp api:/data/copia.db ./copia.db` en un directorio protegido. Retirar el duplicado del volumen al concluir. Proteger y cifrar las copias. No versionarlas.
- **Restauración**. Probar primero en un entorno aislado. Detener la API, preservar la base actual junto a sus archivos WAL y SHM, y restaurar la copia en un directorio limpio con permisos del servicio. La ruta nativa es `data/aiguard.db` o `AIGUARD_DB`. En Docker es `/data/aiguard.db` con UID 10001. Rotar las claves y revisar revocaciones posteriores al respaldo antes de reconectar. Validar salud, sitio, cámaras y bandeja. Nunca usar `down -v` para actualizar.
- **Retención**. Siete días por defecto, configurable entre 1 y 30. La limpieza de eventos y auditoría corre al iniciar, al cambiar la configuración y cada diez minutos. Reducir el plazo elimina historial vencido inmediatamente, incluso casos abiertos. Las cuentas y la configuración persisten. Ajustar por separado grabaciones de Frigate, copias y acceso al disco. En ruta nativa el procesamiento crea un MP4 temporal por análisis. Usar un directorio temporal cifrado o en RAM y revisar remanentes tras un corte abrupto.
- **Límites**. Cada tres segundos se consulta una ventana móvil de quince minutos y hasta cien eventos de persona. `window_full`, `invalid_event` o un intervalo desconectado requieren cotejar con Frigate. Un evento anterior a la habilitación queda fuera. El resumen de métricas solo cubre eventos recibidos. Mantener relojes sincronizados.
- **Trabajo pendiente**. Un único consumidor analiza clips terminados de hasta 32 MiB y 180 segundos, tomando hasta cinco capturas. Hay tres intentos, con esperas de 10 y 20 segundos. Un evento sin fin se deriva a revisión después de cinco minutos y los reintentos. Pausar una cámara interrumpe nuevas lecturas y deja trabajos pendientes para la reactivación. Un análisis en curso puede terminar. La cámara y Frigate siguen operando por separado.
- **Canal**. La entrega actual es bandeja local y consola. No hay WhatsApp, push, despacho de emergencias ni control físico. La API no conserva una videoteca. Si Frigate elimina el clip, la referencia puede quedar sin evidencia.

## Prueba de campo antes de escalar

| Ensayo | Qué verificar | Qué registrar |
| --- | --- | --- |
| Paso, apoyo, ascenso y oclusión con participantes autorizados | Comparar evidencia, etiqueta humana y modelo de día y de noche | Escenas totales, no detectadas por Frigate, omitidas por AIGuard, discrepancias e inconclusos |
| Zona interior con modelo detenido | Aviso local independiente y un solo caso por evento | Hora de aparición, aviso y toma, demora hasta el diagnóstico |
| Clip ausente y conexión interrumpida | Advertencia visible, recuperación y conciliación con Frigate | Intervalos sin cobertura, reintentos y evidencia faltante |
| Reinicio y dos operadores | Persiste el responsable y un segundo intento informa conflicto | Historial antes y después, tiempo hasta recuperar la bandeja |
| Carga progresiva | Preservar grabación y detección al sumar trabajo | CPU, RAM, cola, latencia mediana y p95, demora del último clip |

Definir los umbrales con el responsable del piloto antes de medir. No extrapolar el rendimiento del ensayo de cola a 16 cámaras. La prueba automática usa un video sintético, respuestas HTTP controladas y una base temporal.

# ResilienceLab

Plataforma local de matrícula universitaria para investigar **consistencia, escalabilidad y resiliencia** con Docker. Las secciones 1 y 2 de `prompt_master.md` están implementadas. La segunda amplía el proyecto existente y conserva sus cursos, matrículas y volúmenes.

Incluye Express, PostgreSQL, frontend sin framework, Traefik, Prometheus, Grafana y k6 en contenedor. Permite una, dos o tres instancias, matrículas con control transaccional e idempotencia, experimentos reales y exportación JSON/CSV. No requiere un proveedor cloud ni instalaciones globales de dependencias.

Si es tu primera vez usando Docker y estas herramientas, empieza por la [guía para principiantes](docs/GUIA_PRINCIPIANTES.md): explica cada componente, qué comando ejecutar, qué resultado observar y cómo presentarlo.

## Inicio en Windows 11

Abre PowerShell desde la barra de direcciones del Explorador en esta carpeta, o ejecuta:

```powershell
Set-Location 'C:\Users\jpjoc\Desktop\cloud_project'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-env.ps1 -RequireDocker
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Necesitas Docker Desktop iniciado con contenedores Linux y WSL2. La primera construcción descarga imágenes y paquetes; posteriormente todo el sistema funciona localmente. El bypass de PowerShell se aplica solo al proceso invocado, sin cambiar políticas permanentes ni necesitar una consola de administrador.

El inicio usa **dos réplicas**, crea `.env` si falta, genera las claves locales que falten, construye las imágenes, aplica migraciones pendientes y espera servicios saludables. El trabajo `migrate` termina con código 0 y no necesita seguir activo. No se borran datos al iniciar o restaurar.

| Recurso | Dirección |
| --- | --- |
| Aplicación | http://localhost:8080 |
| Estado básico | http://localhost:8080/api/status |
| Estado de réplicas | http://localhost:8080/api/system |
| Grafana | http://localhost:3000/d/resiliencelab-mvp |
| Prometheus | http://localhost:9090 |

Las credenciales de Grafana están en `.env`: `GRAFANA_ADMIN_USER` y `GRAFANA_ADMIN_PASSWORD`. No compartas ese archivo. Los únicos puertos publicados son los anteriores, vinculados a `127.0.0.1`; PostgreSQL y los backends no publican puertos. Si existe conflicto, cambia `APP_PORT`, `GRAFANA_PORT` o `PROMETHEUS_PORT` en `.env` y ejecuta el inicio otra vez. El PostgreSQL existente en 5432 de Windows no interfiere.

La interfaz tiene tres vistas: **Matrícula**, **Cursos y cupos** y **Estado del sistema**. La vista de cursos es administrativa de consulta; no permite alterar contadores. El estado realiza sondeos y muestra resultados reales de experimentos y enlaces al monitoreo.

## Operación

```powershell
# Estado y logs; agrega -Follow para seguir los logs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\status.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\logs.ps1 -Service backend-1

# Cambiar topología y restaurar dos instancias
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\set-replicas.ps1 -Replicas 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\set-replicas.ps1 -Replicas 3
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1

# Detener y retirar contenedores/red conservando volúmenes
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop.ps1
```

El cambio de topología actualiza rutas y targets y reinicia Traefik para que lea la configuración de forma reproducible en Windows. Puede haber una breve interrupción durante esa operación; no se afirma escalado sin interrupciones. Una caída se demuestra por separado sobre una topología estable.

`start.ps1 -Replicas 3` también construye e inicia directamente tres instancias. `-NoBuild` reutiliza las imágenes actuales. No uses `docker compose up` sin la configuración de los scripts para elegir una cantidad diferente: los scripts coordinan servicios, rutas, sondeos y monitoreo. Los servicios opcionales usan el perfil `extra`; las herramientas usan `test`.

## Pruebas y resultados

```powershell
# Validación, salud/errores, API, SQL, idempotencia, privilegios y monitoreo
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test.ps1

# Comparación reproducible 1–3 y 3–1 con la misma carga
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\compare.ps1 -Rounds 2 -DurationSeconds 20 -Vus 10

# Cien solicitudes para diez cupos
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-concurrency.ps1

# Caída y recuperación de una réplica bajo tráfico k6
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-failure.ps1

# Lectura equivalente sin demora y con 250 ms de retraso autorizado
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-degradation.ps1 -DelayMs 250

# Matrícula idempotente antes/después de reiniciar procesos
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-restart.ps1

# Todos los experimentos y exportación del histórico
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-experiments.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\export-results.ps1
```

Los scripts individuales `test-one.ps1` y `test-three.ps1` ejecutan la carga con esa topología. `compare.ps1` y `run-experiments.ps1` restauran dos instancias al terminar. Los fixtures de matrícula se retiran sin tocar cursos ni matrículas del portal; ningún script borra volúmenes.

Resultados medidos el 12/11/2026:

- Suite ampliada: **17 pruebas correctas**, incluida comprobación con servicios nuevos y base inicialmente vacía.
- Concurrencia: **100 solicitudes, 10 cupos, 10 confirmaciones, 90 rechazos**, filas y contador verificados en SQL.
- Idempotencia concurrente: doce solicitudes con la misma clave devolvieron una sola matrícula, once como replay.
- Comparación de carga: media de **184,69 RPS con una réplica** y **185,27 RPS con tres**, dos repeticiones por configuración. La diferencia pequeña no demuestra una mejora general de rendimiento.
- Caída: k6 registró **0,85 % de errores** en la ventana completa; la réplica superviviente siguió atendiendo y la recuperada volvió a recibir tráfico.
- Demora controlada: la media pasó de **3,36 ms a 254,21 ms** con 250 ms añadidos, sin errores HTTP en ese escenario.

Consulta [resultados completos](docs/RESULTADOS.md), [metodología](docs/PRUEBAS.md) y los JSON/CSV de `artifacts/`. Los CSV `*-resources.csv` son muestras reales de Docker, no estimaciones. Las pruebas de carga no equivalen a una certificación de producción.

La comprobación adicional de arranque desde cero está en `scripts/test-fresh-start.ps1`. Crea un proyecto aislado con puertos 18080/13000/19090 y tres volúmenes nuevos; conserva esos volúmenes e identifica sus nombres en `artifacts/freshcheck.json`. No la repitas innecesariamente si quieres minimizar espacio.

No hay un navegador conectado a esta sesión: se verifican entrega HTTP y comportamiento de servidor, pero queda pendiente la revisión visual y de clics de las tres vistas en tu navegador. No se atribuyen capturas o pruebas de navegador que no se hayan ejecutado.

## Arquitectura e invariantes

El navegador llega a Traefik, que enruta archivos a Nginx y `/api` a las instancias Express activas. Cada instancia tiene pool y métricas propios; los únicos estados de negocio compartidos se guardan en PostgreSQL. Prometheus consulta directamente cada backend y Grafana utiliza ese datasource aprovisionado.

La matrícula bloquea el curso dentro de una transacción mediante `lock_course()`. El trigger reserva un cupo con un incremento condicionado y la restricción única impide duplicados. La API usa un rol restringido sin permiso de UPDATE directo sobre cursos ni borrado de matrículas; las funciones de bloqueo/reserva ejecutan únicamente sus operaciones fijas con permisos del propietario. El migrador y las herramientas de pruebas son administrativos locales.

`Idempotency-Key` es opcional para mantener compatibilidad. Cuando se envía, un lock transaccional por clave, un hash y una respuesta persistida permiten recuperar la misma matrícula desde otra instancia o tras reiniciar. Reutilizar la clave con otros datos produce 409. Solo se guardan operaciones exitosas. La interfaz conserva la clave de un intento pendiente mientras sus datos no cambien; una recarga del navegador pierde esa memoria, aunque la unicidad sigue protegiendo la matrícula.

`/live` indica proceso vivo; `/ready` comprueba PostgreSQL y el esquema. Traefik consulta readiness cada dos segundos. Hay un intervalo de detección del fallo que puede generar errores. Compose no proporciona recuperación del equipo físico y `unhealthy` no implica reinicio automático. PostgreSQL, proxy y host siguen siendo puntos únicos de fallo.

## API principal

| Método y ruta | Resultado |
| --- | --- |
| `GET /api/courses` | Cursos, capacidad, matriculados y cupos |
| `POST /api/enrollments` | Confirmación 201, conflicto 409, validación 400 |
| `GET /api/enrollments?studentId=EST-001` | Últimas cien matrículas, filtro opcional |
| `GET /api/enrollments/1` | Detalle o 404 |
| `GET /api/status` | Estado básico y conexión |
| `GET /api/admin/overview` | Resumen administrativo de consulta |
| `GET /api/system` | Réplicas configuradas y sondeadas, fecha y enlaces |
| `GET /api/lab/results` | Últimos treinta experimentos |
| `GET /api/lab/events` | Últimos treinta eventos |
| `GET /api/lab/probe?delayMs=250` | Lectura de prueba, requiere `X-Lab-Token`, demora máxima 1000 ms |
| Internos `/live`, `/ready`, `/health`, `/metrics` | Salud y métricas, sin acceso directo desde el host |

Las respuestas incluyen `instanceId` y cabeceras de instancia/request ID. Un replay conserva el registro de matrícula y responde con `replayed=true`; el identificador de instancia corresponde al proceso que lo atiende ahora.

## Variables, monitoreo y seguridad

`.env.example` enumera puertos, usuario/base/clave de PostgreSQL, credenciales de Grafana, `API_DB_PASSWORD`, `LAB_TOKEN` y `PGPOOL_MAX`. El inicio agrega las claves nuevas a un `.env` de la sección 1 sin reemplazar las anteriores. Cambiar en `.env` la clave de un PostgreSQL o usuario Grafana ya inicializado no cambia automáticamente esas credenciales persistidas; el rol específico de la API sí se configura por el migrador.

Las imágenes base están fijadas por digest y npm por `package-lock.json`. Los backends usan usuario no root, filesystem de solo lectura, capacidades eliminadas y `no-new-privileges`. El socket de Docker no se monta. El token de laboratorio no se entrega al frontend ni se guarda en métricas/resultados. Es un entorno educativo con datos ficticios, sin autenticación institucional, TLS ni alta disponibilidad de base de datos.

Grafana tiene 17 paneles: RPS, media/p95, errores, disponibilidad, salud DB, pool, recursos Node, comparaciones k6 y eventos. Las anotaciones se generan al ocurrir los eventos. Los contadores reinician con cada proceso; Prometheus conserva el histórico. Una tasa puede mostrar «No data» al principio y una media puede resultar indefinida si no hay tráfico en la ventana. Los 409 cuentan como fallos HTTP, aunque protejan correctamente un cupo. La retención de Prometheus es de 3 días o 256 MB de bloques más sus archivos de trabajo; los logs rotan a dos archivos de 5 MB por servicio.

## Archivos y exposición

- `backend/`, `frontend/`, `database/migrations/`: aplicación y esquema.
- `compose.yaml`, `docker/`: servicios, imágenes y configuración de ejecución.
- `monitoring/`: targets, provisioning y generador reproducible del dashboard.
- `scripts/`, `tests/`: operación y verificaciones, compatibles con Windows PowerShell 5.1.
- [Arquitectura y diagramas Mermaid](docs/ARQUITECTURA.md).
- [Metodología de pruebas](docs/PRUEBAS.md), [resultados y conclusiones](docs/RESULTADOS.md).
- [Guion de exposición](docs/DEMO.md).
- [Verificación final](docs/VERIFICACION_SECCION_2.md).
- `artifacts/`: evidencia de ejecución y exportaciones, ignorada por Git.
- **`REGISTRO_CAMBIOS_Y_LIMPIEZA.txt`**: inventario histórico y actualización de sección 2, imágenes, volúmenes, cache y comandos específicos para liberar espacio después.

Los documentos de sección 1 se conservan como registro histórico; este README y los documentos de sección 2 describen la implementación actual.

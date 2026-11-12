# Metodología de pruebas y reproducción

## Punto de partida

La sección 1 se volvió a comprobar antes de editarla: 12 pruebas correctas. `artifacts/section1-baseline.txt` conserva la ejecución. La suite ampliada comprueba regresión, idempotencia, rol restringido, sondeo y retraso controlado. El script detecta la cantidad configurada de réplicas y espera que todas respondan.

Ejecuta los experimentos secuencialmente: comparten la configuración de rutas y targets del proyecto. No lances cambios de topología o escenarios desde dos terminales a la vez.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test.ps1
```

Las pruebas crean cursos con identificadores únicos y eliminan exclusivamente sus propias filas. No restablecen cursos del portal ni borran volúmenes. Utilizan el propietario de PostgreSQL dentro de un contenedor temporal para preparar y verificar fixtures; las llamadas HTTP se atienden mediante el rol restringido del backend.

## Comparación de una y tres réplicas

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\compare.ps1 -Rounds 2 -DurationSeconds 20 -Vus 10
```

Se usa el mismo endpoint de consulta `/api/courses`, la misma base de datos, diez usuarios virtuales constantes, veinte segundos de carga y una pausa de 50 ms entre iteraciones. Antes de cada ejecución se realizan treinta consultas de calentamiento y se comprueba que todas las instancias configuradas reciban tráfico. El orden de dos rondas es 1–3 y 3–1 para reducir el sesgo de calentamiento y orden. No se vacían caches del sistema ni se reclaman condiciones de laboratorio aislado.

Los scripts individuales `test-one.ps1` y `test-three.ps1` usan las mismas condiciones. El perfil representa clientes concurrentes con pausa y un endpoint sencillo, no la capacidad máxima del sistema. Dos repeticiones por configuración permiten observar variación, pero no sostienen inferencias estadísticas amplias. Otras aplicaciones, WSL2 y el generador de carga comparten el mismo equipo.

## Qué se mide

- Solicitudes por segundo: `http_reqs.rate` de k6 durante la ejecución.
- Latencia media y p95: `http_req_duration`, en milisegundos. No incluyen DNS/conexión/TLS; sí envío, espera y recepción HTTP según k6.
- Proporción de errores: `http_req_failed.rate`, número entre 0 y 1. En los escenarios de lectura cualquier respuesta no esperada se registra; los errores de la caída no se descartan.
- CPU/memoria: muestras reales de `docker stats` de los contenedores en ejecución del proyecto, identificados por Compose. Se guardan timestamp, porcentaje de CPU y memoria reportada. Son muestras, no un máximo continuo ni el consumo total del equipo. 100 % de CPU en Docker equivale aproximadamente a un núcleo, y puede superar 100 % con varios núcleos.
- Recursos del proceso Node.js en Grafana: memoria residente y tasa de segundos de CPU desde las métricas del proceso. Su alcance es el proceso, no todo el contenedor ni WSL2.

La toma de muestras consume recursos y se aplica a ambas configuraciones. No se usó un exportador de contenedores que requiriera acceso privilegiado al host. El tiempo de levantamiento/cambio de topología queda fuera de la medición k6.

## Escenarios A y B: caída y recuperación

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-failure.ps1
```

Se configura el estado normal de dos réplicas y se lanza k6 durante 35 segundos. Tras cuatro segundos se detiene intencionalmente `backend-2`. Se registra un evento real en PostgreSQL y una anotación de Grafana. Tras cinco segundos de convergencia se toman veinte respuestas y se comprueba que todas las observadas sean 200 desde `backend-1`.

Se inicia nuevamente `backend-2`, se esperan seis segundos y se toman otras veinte respuestas para comprobar que vuelve a recibir tráfico. Las observaciones llevan fecha, estado, instancia y duración. El resumen k6 incluye toda la ventana, incluso el intervalo de detección del fallo. `finally` intenta recuperar la instancia y retira solo el contenedor temporal k6 creado por ese escenario.

Las esperas acotadas son condiciones del guion de prueba; no son una garantía universal de tiempo de recuperación. Un error en la prueba hace visible que el equipo necesitó más tiempo o que el sistema no cumplió la comprobación. Los eventos marcan los comandos de control y las observaciones prueban el comportamiento posterior; no equivalen a medir con precisión cada milisegundo de indisponibilidad.

## Escenario C: alta concurrencia

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-concurrency.ps1
```

Envía cien matrículas simultáneas de estudiantes ficticios distintos para un curso temporal de diez cupos. Deben existir diez respuestas 201, noventa rechazos `COURSE_FULL`, diez filas en PostgreSQL y un contador igual a diez. El fixture se elimina al terminar, incluso ante un error. El JSON conserva el resultado y las instancias observadas. Los 409 son rechazos correctos de negocio; no significan corrupción ni un objetivo de disponibilidad fallido.

## Escenario D: degradación controlada

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-degradation.ps1 -DurationSeconds 20 -Vus 10 -DelayMs 250
```

Ejecuta el mismo endpoint de lectura `/api/lab/probe`, primero sin demora y luego con 250 ms, manteniendo dos réplicas y la misma carga. El token se pasa mediante variables de entorno del contenedor, no se escribe en los resultados. La espera es asíncrona, se limita a esa petición y no bloquea deliberadamente el hilo de Node ni mantiene una transacción abierta. Se mide el impacto real; no se fuerza una cantidad de errores esperada.

## Todos los escenarios y exportación

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-experiments.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\export-results.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1
```

Cada ejecución deja un JSON con resumen y métricas originales de k6. Las muestras de recursos quedan en `*-resources.csv`. `results.json` y `results.csv` exportan las ejecuciones guardadas en PostgreSQL. La vista de estado muestra las últimas treinta y el dashboard las más recientes de cada combinación de escenario y réplicas; los archivos y la tabla conservan el histórico completo.

`run-experiments.ps1` restaura dos instancias en `finally`. Los scripts individuales de una/tres réplicas dejan esa topología visible para la demostración; usa `restore.ps1` al terminar. Ningún script de prueba borra volúmenes.

## Inicio desde una base vacía

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-fresh-start.ps1
```

Se crea un proyecto Compose aislado con sufijo de fecha, volúmenes nuevos y puertos 18080, 13000 y 19090. Usa las imágenes ya construidas y la misma configuración de dos réplicas. Ejecuta migraciones desde cero y la suite completa contra sus propios servicios. Se retiran sus contenedores al terminar; sus tres volúmenes se conservan e identifican en `artifacts/freshcheck.json` porque el prompt prohíbe borrar volúmenes sin autorización. Cada repetición crea otros tres volúmenes: revisa el TXT para eliminarlos cuando ya no los necesites.

## Monitoreo y calidad

Los scrapes y health checks quedan fuera del contador de tráfico de aplicación. Las tasas y percentiles por histogramas necesitan varias muestras. El dashboard incluye RPS, media, p95, errores, disponibilidad, conexión de base de datos, pool y recursos Node. También presenta resúmenes k6 reales y anotaciones de escala, caída y recuperación. Los valores de experimentos se exportan desde `lab_runs` y no se generan aleatoriamente.

Se comprueba configuración de Nginx/Prometheus, sintaxis JavaScript/PowerShell, invariantes SQL y permisos. El acceso de navegador disponible en esta sesión se debe registrar en el informe final: una entrega HTTP correcta o una prueba de API no demuestra por sí sola que los clics y el diseño se hayan revisado visualmente.

La comprobación adicional `docker compose --profile test run --rm --no-deps tests node /app/tests/monitoring-check.js` valida las 17 expresiones del dashboard, el aprovisionamiento, los recursos de proceso, los resultados almacenados y las anotaciones reales. Grafana sondea los archivos cada 30 segundos para evitar depender de notificaciones de archivos del montaje Windows.

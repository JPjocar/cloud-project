# Verificación final de la sección 2

Fecha: **12 de noviembre de 2026**, America/Lima. El usuario autorizó continuar con la sección 2 después de finalizar el MVP. Se releyó el prompt completo y se revisó el código existente. No se creó otro proyecto para reemplazarlo.

## Evidencia ejecutada

| Comprobación | Resultado | Evidencia |
| --- | --- | --- |
| Regresión antes de editar | 12 pruebas correctas | `artifacts/section1-baseline.txt` |
| Construcción de imágenes sección 2 | Backend y frontend construidos correctamente | Imágenes `resiliencelab-*:section2` |
| Migraciones sobre volumen existente | 003 y 004 aplicadas, 001/002 conservadas | `schema_migrations`, logs de `migrate` |
| Suite final en proyecto principal | **17 correctas, 0 fallidas, 0 omitidas** | `artifacts/tests-latest.txt` |
| Inicio desde base vacía y servicios nuevos | Suite de **17 correctas**, contenedores retirados después | `artifacts/freshcheck-tests.txt`, `artifacts/freshcheck.json` |
| Persistencia tras reiniciar ambos backends | Mismo ID de matrícula, replay verdadero y un solo cupo | `artifacts/persistence-result.json` |
| Una y tres réplicas | Dos mediciones de 20 s por topología, 10 VUs, orden 1–3–3–1 | `artifacts/baseline-*.json`, CSV de recursos |
| Alta concurrencia | 100 solicitudes: 10 confirmaciones, 90 rechazos, contador y filas 10 | `artifacts/concurrency-20261112-144506.json` |
| Caída bajo carga | 35 s de tráfico, 0,85 % de errores reales; 20 respuestas correctas desde backend-1 después de converger | `artifacts/failure-20261112-144517-535*.json` |
| Recuperación | backend-2 volvió a atender solicitudes, confirmado entre 20 observaciones | JSON de recovery del escenario anterior |
| Degradación de lectura | Media 3,36 → 254,21 ms; 0 % de errores con 250 ms añadidos | JSON `degradation-*` |
| Dashboard final | 17 paneles aprovisionados, todas sus expresiones PromQL válidas y 24 anotaciones reales al comprobar | `artifacts/monitoring-final.json` |
| Configuración | `promtool check config`, `nginx -t`, `docker compose config --quiet`: correctos | Comandos ejecutados dentro de los contenedores |
| Sintaxis | Scripts PowerShell y JavaScript comprobados | Analizador de PowerShell 5.1 y `node --check` |
| Consistencia posterior | Cero cursos con contador distinto a filas; cero fixtures `TEST-*`; cinco cursos originales intactos | Consultas SQL posteriores |

Las siete ejecuciones k6 guardadas son cuatro de comparación, una de fallo y dos de degradación. Sus cifras completas, muestras y conclusiones están en [RESULTADOS.md](RESULTADOS.md). La prueba de concurrencia utiliza solicitudes simultáneas desde Node y se exporta por separado; no se presenta como otro benchmark k6.

## Cobertura de las 17 pruebas

Se prueban normalización y rechazo de entradas; liveness frente a readiness con una conexión no disponible en un servidor de prueba; respuestas 500/503 sin detalles internos; recursos frontend por HTTP; conexión real a PostgreSQL; distribución entre las instancias configuradas; matrícula, detalle y filtro; decremento y rechazo de cupos; duplicados simultáneos; triggers y unicidad mediante SQL directo; recolección de métricas e incremento real del contador; datasource/dashboard de Grafana; idempotencia concurrente y conflicto de clave; privilegios del rol API; sondeos del sistema y resumen administrativo; y autorización/límite/ausencia de escritura en la lectura degradada.

Los errores JSON de nivel `error` que aparecen al principio de los reportes de pruebas corresponden al test controlado de manejo de 500/503. No se detuvo PostgreSQL del proyecto para ese test unitario. Las demás comprobaciones de API y SQL sí usan PostgreSQL real y Traefik.

## Problemas detectados y corregidos

1. **Permisos y bloqueo:** `SELECT FOR UPDATE` requiere permiso de escritura. En lugar de conceder UPDATE directo sobre cursos al rol API, se creó `lock_course()` con permisos del propietario y ruta de búsqueda fija. La suite verifica que el rol siga sin UPDATE, DELETE, DDL ni privilegios administrativos y que las matrículas funcionen.
2. **Series históricas durante la migración de monitoreo:** las etiquetas nuevas de descubrimiento podían coexistir temporalmente con muestras antiguas almacenadas. Las comprobaciones seleccionan los targets actuales con etiqueta `replica` y sincronizan el contador con ambos procesos antes de verificar su incremento.
3. **Recarga del dashboard en Windows:** Grafana mantenía el dashboard antiguo porque el montaje no notificó el cambio de archivo. Se configuró `updateIntervalSeconds: 30` para usar sondeo periódico y se reinició Grafana conservando su volumen. Después se verificaron los 17 paneles a través de su API y todas las consultas en Prometheus. La prueba de integración ahora exige 17 paneles, no un mínimo que permitiera pasar al dashboard anterior.
4. **Compatibilidad de PowerShell:** el análisis estático encontró una interpolación con `:` en el mensaje de rondas; se delimitó la variable. Se mantiene la captura de stderr nativo compatible con Windows PowerShell 5.1.

## Revisión de seguridad y operación

Se comprobó el rol API no superusuario y sus privilegios; la API no escribe directamente los cupos y no expone rutas para borrar datos. Las consultas de entrada usan parámetros, la demora requiere token y tiene un límite, los logs omiten cuerpos y secretos, las métricas no contienen estudiantes, los contenedores de backend usan usuario no root y restricciones de privilegios, y solo se publican puertos de loopback. Nginx mantiene CSP y cabeceras de seguridad. No se montó el socket de Docker ni se añadieron agentes con privilegios del host.

El propietario de PostgreSQL queda en el migrador y las herramientas de pruebas locales. La aplicación no autentica estudiantes y la vista administrativa es de consulta. No se ofrece disponibilidad del 100 %, alta disponibilidad de la base de datos ni protección ante pérdida del host. Los sondeos muestran disponibilidad observada, no una garantía futura. Los experimentos deben ejecutarse secuencialmente para evitar cambios simultáneos de topología.

No se instalaron programas en Windows, no se cambió WSL2, PATH, firewall, políticas permanentes de PowerShell ni configuración importante del equipo. Se añadió una imagen k6 de 111 MB mostrados por Docker; las dependencias npm existentes se reutilizaron. Se mantuvieron las imágenes de sección 1 y se construyeron las de sección 2.

## Recursos conservados y limpieza

El proyecto principal queda con dos backends saludables; el tercero existe detenido tras la prueba de escala. `migrate` finaliza con código 0. Las tres áreas de datos principales siguen en sus volúmenes originales.

La prueba de arranque desde cero creó `resiliencelab-freshcheck-20261112144835` con tres volúmenes nuevos. Sus contenedores y red fueron retirados; **sus volúmenes se conservaron** porque el prompt exige autorización para borrar volúmenes persistentes. Los nombres exactos están en `artifacts/freshcheck.json` y en el TXT de limpieza. No se retiraron recursos previos de otros trabajos.

El inventario final contiene 18 imágenes, 24 volúmenes y 76 registros de caché en todo Docker, incluidos los de otros proyectos. Esos totales no son todos recursos de ResilienceLab. `REGISTRO_CAMBIOS_Y_LIMPIEZA.txt` distingue los recursos creados y da instrucciones específicas para retirarlos después de la exposición.

## Límite de verificación

No hubo navegador conectado en esta sesión. Se verificaron HTML/CSS/JS por HTTP y la lógica del servidor mediante pruebas, pero **no se ejecutaron clics, capturas ni inspección visual de las vistas desktop/móvil**. La alternativa es recorrer manualmente [DEMO.md](DEMO.md) en el navegador del equipo. No se afirma haber realizado esa revisión.

Los paneles fueron comprobados por API y por consulta PromQL, no mediante inspección visual de Grafana. Las métricas CPU/memoria tienen el alcance y límites definidos en [PRUEBAS.md](PRUEBAS.md). No se realizaron pruebas contra sistemas externos ni se implementó un despliegue empresarial/cloud; se documentó únicamente su posible arquitectura.

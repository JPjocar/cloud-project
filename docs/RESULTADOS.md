# Resultados medidos de ResilienceLab

Fecha de la sesión: 12 de noviembre de 2026, America/Lima. Las tablas se generan desde los archivos exportados; no contienen valores simulados.

## Ejecuciones k6

La comparación de capacidad usa `/api/courses`, 10 usuarios virtuales, pausa de 50 ms y 20 segundos por ejecución. Se hicieron dos repeticiones con cada topología, en orden 1–3–3–1. La degradación utiliza el mismo endpoint de lectura protegido con 0 y 250 ms de demora; la prueba de caída mantiene tráfico durante 35 segundos.

| Escenario | Réplicas | Solicitudes | RPS | Media ms | p95 ms | Errores % | Archivo original |
| --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 1 | 3680 | 183.59 | 3.73 | 6.31 | 0.00 | [JSON](../artifacts/baseline-r1-20261112-144144-835.json) |
| baseline | 3 | 3710 | 185.22 | 3.13 | 5.07 | 0.00 | [JSON](../artifacts/baseline-r3-20261112-144312-184.json) |
| baseline | 3 | 3710 | 185.31 | 3.07 | 4.75 | 0.00 | [JSON](../artifacts/baseline-r3-20261112-144346-743.json) |
| baseline | 1 | 3720 | 185.79 | 3.11 | 4.82 | 0.00 | [JSON](../artifacts/baseline-r1-20261112-144426-629.json) |
| failure | 2 | 5513 | 157.38 | 12.78 | 4.94 | 0.85 | [JSON](../artifacts/failure-20261112-144517-535.json) |
| degradation-baseline | 2 | 3700 | 184.58 | 3.36 | 5.37 | 0.00 | [JSON](../artifacts/degradation-baseline-r2-20261112-144606-679.json) |
| degradation | 2 | 660 | 32.77 | 254.21 | 256.72 | 0.00 | [JSON](../artifacts/degradation-r2-20261112-144645-301.json) |

## Muestras de recursos de backend

Suma de los procesos/contenedores de backend presentes en cada muestra de `docker stats`. La CPU es un promedio de las muestras agregadas; la memoria es el máximo de esas muestras agregadas, no un pico continuo. No incluye el generador, PostgreSQL, monitoreo ni toda la sobrecarga de Docker/WSL2.

| Ejecución | Réplicas | Muestras | CPU media muestreada % | Memoria máxima muestreada MiB |
| --- | --- | --- | --- | --- |
| [baseline-r1-20261112-144144-835](../artifacts/baseline-r1-20261112-144144-835-resources.csv) | 1 | 5 | 19.28 | 39.39 |
| [baseline-r1-20261112-144426-629](../artifacts/baseline-r1-20261112-144426-629-resources.csv) | 1 | 5 | 14.44 | 42.77 |
| [baseline-r3-20261112-144312-184](../artifacts/baseline-r3-20261112-144312-184-resources.csv) | 3 | 5 | 26.01 | 111.96 |
| [baseline-r3-20261112-144346-743](../artifacts/baseline-r3-20261112-144346-743-resources.csv) | 3 | 6 | 17.59 | 116.83 |

## Interpretación y conclusiones

1. **Consistencia:** la prueba de 100 matrículas para 10 cupos confirmó 10 y rechazó 90, con verificación SQL de filas y contador. Las pruebas de duplicados e idempotencia confirmaron una sola matrícula por operación. Esta conclusión se limita a los escenarios ejecutados y al esquema sin modificaciones administrativas.
2. **Escala:** la media de RPS de las dos ejecuciones fue 184.69 con una réplica y 185.27 con tres, una diferencia aproximada de 0.31 %. Es pequeña en esta carga con pausa y no demuestra una mejora general ni una diferencia estadísticamente significativa. Añadir procesos aumenta recursos y conexiones; PostgreSQL sigue compartido.
3. **Caída y recuperación:** durante toda la ventana k6 hubo 0.85 % de errores. Tras la espera de convergencia se observaron 20 respuestas correctas desde la réplica superviviente y, después de la recuperación, 20 respuestas que incluyeron nuevamente backend-2. Las observaciones con fecha están en los JSON failure-*-down y failure-*-recovery. No se ocultan los errores del intervalo de detección.
4. **Degradación:** al añadir 250 ms en la lectura controlada, la media pasó de 3.36 a 254.21 ms y los RPS de 184.58 a 32.77. Se registró 0.00 % de errores en esa ejecución. El aumento de latencia y menor tráfico son coherentes con el mismo número de clientes esperando más por respuesta.
5. **Límites:** las pruebas se realizaron en un solo Windows con Docker Desktop/WSL2, con otras aplicaciones y sin aislamiento de CPU. Dos repeticiones no constituyen una evaluación de producción. Un fallo con pocos valores extremos puede tener media superior al p95; ambos son estadísticas válidas de esa distribución. La caída de todo el host, del proxy o de PostgreSQL sigue fuera de la protección demostrada.

## Evidencia y reproducción

Los JSON originales contienen también las métricas completas de k6. `artifacts/results.csv` y `artifacts/results.json` exportan el histórico guardado en PostgreSQL. `resource-summary.json` resume los CSV de muestras sin sustituirlos. Consulta `PRUEBAS.md` para los comandos y `DEMO.md` para la exposición. Ejecuta `node tests/generate-report.cjs` tras exportar nuevos experimentos para regenerar este documento; usa Node.js ya instalado o un contenedor.

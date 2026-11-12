# Guion de exposición de ResilienceLab

Duración sugerida: 12–15 minutos. Prepara Docker Desktop en modo Linux y abre PowerShell en la carpeta. Utiliza solo datos ficticios. Los experimentos pueden durar varios minutos; ten preparados los resultados ya exportados si el tiempo de clase es limitado.

## 1. Presentación y problema (1 minuto)

Explica: «ResilienceLab es una matrícula universitaria local con cupos limitados. El problema no es solo atender más solicitudes: debemos evitar que dos procesos confirmen el mismo cupo y poder observar lo que ocurre si uno falla».

Muestra los diagramas de `docs/ARQUITECTURA.md`: navegador, Traefik, frontend, réplicas Express, PostgreSQL, Prometheus y Grafana. Aclara que todo corre en un solo equipo con Docker Desktop/WSL2.

## 2. Inicio y contenedores (1 minuto)

```powershell
Set-Location 'C:\Users\jpjoc\Desktop\cloud_project'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\status.ps1
```

Muestra los servicios saludables. `migrate` aparece terminado con código 0 porque aplica o comprueba migraciones y finaliza; no es un fallo. El backend tiene dos instancias y PostgreSQL conserva los datos en un volumen.

## 3. Matrícula y consistencia (2 minutos)

Abre http://localhost:8080. En **Matrícula**, selecciona un curso y registra un estudiante ficticio con un código nuevo, por ejemplo `DEMO-2026-001`. Muestra la confirmación, el identificador y la disminución de un cupo. Consulta el historial por código y repite la misma matrícula para observar el rechazo por duplicado sin consumir otro cupo.

En **Cursos y cupos**, muestra capacidad, matriculados, cupos restantes y ocupación. Es una vista de consulta administrativa; no permite modificar contadores a mano.

Explica: «La base de datos, no la memoria de cada proceso, coordina la reserva. El bloqueo por curso y un incremento condicionado impiden sobrepasar su capacidad. Una clave de idempotencia permite recuperar la misma confirmación cuando el cliente reintenta».

## 4. Balanceo y estado (1 minuto)

Pulsa **Actualizar** varias veces y observa la última instancia. Para una evidencia explícita:

```powershell
1..12 | ForEach-Object { (Invoke-RestMethod 'http://localhost:8080/api/status').instanceId }
```

Abre **Estado del sistema** y pulsa **Comprobar ahora**. Enseña las dos instancias y la fecha de su comprobación. El portal hace sondeos reales, no muestra un número fijo como si fuese disponibilidad comprobada.

## 5. Concurrencia (1 minuto)

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-concurrency.ps1
```

Explica el criterio antes de mostrar el resultado: cien estudiantes solicitan diez cupos. Deben confirmarse diez y rechazarse noventa. El script consulta directamente PostgreSQL para verificar filas y contador, guarda un JSON y retira solo el curso temporal. Muestra el resultado de la consola o el JSON `artifacts/concurrency-*.json` más reciente.

## 6. Monitoreo (2 minutos)

Abre http://localhost:3000/d/resiliencelab-mvp, con el usuario y contraseña de `.env`. Ajusta el rango temporal para incluir los experimentos. Espera varios scrapes si acabas de iniciar.

Muestra RPS por instancia, latencia media/p95, errores HTTP, disponibilidad, conexión PostgreSQL, pool y recursos del proceso Node. Explica que `up` significa «Prometheus pudo consultar métricas» y readiness incluye acceso al esquema de la aplicación. Un 409 por falta de cupo es una respuesta de negocio correcta aunque se contabilice como HTTP fallido.

Los paneles de comparación se alimentan de resúmenes k6 realmente guardados. La memoria y CPU del proceso no representan todo Windows ni todo WSL2. Las líneas de anotación corresponden a comandos y eventos del escenario con su fecha real.

## 7. Caída y recuperación bajo carga (2 minutos)

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-failure.ps1
```

Mientras se ejecuta, observa el dashboard y actualiza la vista del sistema. El script mantiene tráfico k6, detiene `backend-2`, espera la convergencia y comprueba respuestas desde `backend-1`. Luego inicia la réplica, comprueba que vuelva a recibir tráfico y conserva observaciones con fecha.

Explica: «Hay un intervalo de detección del fallo. El resumen incluye los errores que realmente ocurrieron. Una prueba exitosa no significa disponibilidad del 100 % ni protección ante la pérdida del portátil».

Al finalizar, ambas instancias deben estar disponibles. Si necesitas recuperar manualmente el estado normal:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1
```

## 8. Escala y degradación (2 minutos)

Muestra `docs/RESULTADOS.md` y `artifacts/results.csv`. Explica que se compararon una y tres réplicas con la misma carga y dos repeticiones, alternando el orden. Con la carga ligera probada, la diferencia de RPS fue pequeña; más réplicas no garantizan mayor rendimiento cuando el límite es otro componente o la propia pausa del cliente.

Para reproducir durante la exposición, si hay tiempo:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\compare.ps1 -Rounds 1 -DurationSeconds 20 -Vus 10
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-degradation.ps1 -DurationSeconds 20 -Vus 10 -DelayMs 250
```

En degradación se compara el mismo endpoint sin demora y con 250 ms de espera autorizada por solicitud. Observa cómo cambia la latencia y el tráfico procesado. No se cambian matrículas ni se inyectan fallos en servicios externos.

## 9. Conclusiones y cierre (1 minuto)

Concluye usando los resultados de la ejecución: «PostgreSQL mantuvo el límite de cupos y la unicidad. El balanceador distribuyó solicitudes y volvió a utilizar la instancia recuperada. La arquitectura permite experimentar con réplicas, pero esta prueba no demuestra que añadir réplicas siempre acelere el sistema. La base de datos y el equipo físico siguen siendo puntos únicos de fallo».

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\export-results.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop.ps1
```

La parada conserva datos. Para liberar espacio después de la presentación, sigue `REGISTRO_CAMBIOS_Y_LIMPIEZA.txt`; borrar solo la carpeta no retira imágenes, volúmenes ni caché Docker.

# ResilienceLab: guía para usarlo y explicarlo desde cero

Este proyecto es una matrícula universitaria de demostración. Puedes registrar estudiantes ficticios, consultar los cupos y observar cómo varias copias del servidor trabajan con una sola base de datos. Las pruebas permiten comprobar qué ocurre con muchas solicitudes o cuando se detiene una de esas copias.

Empieza por los pasos 1 a 5. Cuando ya entiendas la aplicación, recorre las pruebas y el guion de exposición. Los comandos de esta guía se escriben en **PowerShell**, no en la barra del navegador. Espera a que termine un comando antes de ejecutar el siguiente; normalmente verás de nuevo una línea que empieza por `PS`.

## 1. Qué es cada componente

| Componente | Explicación sencilla | Qué demuestra |
| --- | --- | --- |
| Frontend | La página con cursos, formulario e historial; Nginx entrega sus archivos | Interfaz de usuario separada del procesamiento |
| Backend Express | Programa que recibe solicitudes, valida y realiza matrículas | Reglas de negocio y comunicación con PostgreSQL |
| Réplica | Otra ejecución del mismo backend, con su propio proceso | Distribución de trabajo y continuidad cuando una copia falla |
| Traefik | Puerta de entrada que reparte las consultas entre backends disponibles | Balanceo de carga y comprobaciones de disponibilidad |
| PostgreSQL | Base de datos donde se guardan cursos, matrículas y resultados | Persistencia, unicidad y control de cupos concurrentes |
| Prometheus | Recoge periódicamente números del funcionamiento de los backends | Recolección de métricas reales |
| Grafana | Consulta esos números y los presenta en paneles | Visualización del tráfico, tiempos, errores y eventos |
| k6 | Programa que genera solicitudes como varios clientes virtuales | Pruebas reproducibles de carga y comportamiento ante fallos |
| Docker | Ejecuta cada componente en su contenedor | Entornos separados y reproducibles |
| Docker Compose | Describe qué contenedores, redes y volúmenes necesita el proyecto | Levantar y administrar el conjunto |

Una **imagen** es el paquete con el programa y sus dependencias. Un **contenedor** es una ejecución de esa imagen. Un **volumen** conserva datos fuera de la vida del contenedor. Por eso detener y volver a iniciar el proyecto no borra tus matrículas.

Dos réplicas significan dos procesos de backend, no dos bases de datos. Las dos usan PostgreSQL para mantener la misma información. Todo se ejecuta en tu equipo: es una arquitectura distribuida entre procesos/contenedores, sin protección ante la pérdida del portátil completo.

Una matrícula recorre este camino: navegador → Traefik → un backend → PostgreSQL → respuesta al navegador. Prometheus recoge métricas por otra conexión y Grafana las consulta para dibujar los paneles.

## 2. Abrir el proyecto y encenderlo

1. Abre **Docker Desktop** desde Inicio y espera a que su motor esté funcionando.
2. Abre **PowerShell** desde Inicio. No necesitas abrirlo como administrador.
3. Copia este comando y pulsa Enter:

```powershell
Set-Location 'C:\Users\jpjoc\Desktop\cloud_project'
```

4. Inicia el proyecto:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Espera hasta leer `ResilienceLab iniciado` y las tres direcciones. Puede tardar mientras construye o espera contenedores. El comando usa una política temporal para ese proceso; no cambia permanentemente la configuración de PowerShell.

5. Consulta el estado:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\status.ps1
```

En el estado normal hay **siete servicios activos**: frontend, dos backends, PostgreSQL, Traefik, Prometheus y Grafana. `healthy` significa que pasaron sus comprobaciones de salud.

`migrate` con `Exited (0)` es normal: ya comprobó/aplicó la estructura de datos y terminó correctamente. `backend-3` también puede estar detenido: solo se utiliza cuando eliges tres réplicas.

## 3. Abrir las tres páginas

| Página | Dirección | Para qué la abrirás |
| --- | --- | --- |
| Aplicación | http://localhost:8080 | Registrar matrículas, ver cupos y consultar estado |
| Grafana | http://localhost:3000/d/resiliencelab-mvp | Observar gráficas y resultados de experimentos |
| Prometheus | http://localhost:9090 | Consultar métricas directamente; opcional para empezar |

`localhost` significa tu propio equipo. Los números identifican diferentes puertas de entrada; no son tres proyectos distintos.

Grafana pide usuario y contraseña. Desde PowerShell puedes abrir el archivo de configuración con:

```powershell
notepad .env
```76695406

Busca `GRAFANA_ADMIN_USER=` y `GRAFANA_ADMIN_PASSWORD=`. Copia los valores que aparecen después de `=` y cierra el archivo sin modificarlo. La contraseña se generó aleatoriamente: no es la de Windows. No necesitas mostrar `.env` durante la exposición.

## 4. Primera matrícula manual

En http://localhost:8080:

1. Entra en **Matrícula** y observa los cursos disponibles.
2. Anota los cupos libres de Servicios Cloud.
3. Pulsa **Seleccionar** en ese curso.
4. Escribe un código nuevo, por ejemplo `DEMO-001`, y el nombre ficticio `Alex Rivera`.
5. Pulsa **Confirmar matrícula**.
6. Comprueba el mensaje de confirmación y su número de registro.
7. Comprueba que quede un cupo menos y que la matrícula aparezca en la tabla.
8. Usa el filtro de estudiante para buscar `DEMO-001`.
9. Intenta matricular al mismo estudiante en el mismo curso otra vez: debe rechazar el duplicado y conservar los cupos.

Si ya utilizaste ese código en un ensayo anterior, usa `DEMO-002`, `DEMO-003`, etc. Las matrículas manuales persisten después de detener el proyecto.

Puedes decir: **«La confirmación corresponde a una escritura real en PostgreSQL. La base de datos conserva la matrícula y evita que el mismo estudiante ocupe dos cupos en el mismo curso».**

## 5. Qué muestra cada vista de la aplicación

**Matrícula:** catálogo, formulario, confirmaciones e historial. La línea «Última respuesta» muestra qué instancia atendió la solicitud más reciente de la página.

**Cursos y cupos:** resumen de cursos, matrículas, capacidad y ocupación. Es una consulta administrativa; no permite alterar los cupos a mano. Pulsa **Actualizar cupos** después de hacer una matrícula en otra ventana.

**Estado del sistema:** instancias configuradas, instancias que respondieron a comprobaciones reales, fecha de esa consulta, resultados de carga y eventos. Pulsa **Comprobar ahora** para actualizarla; no presupongas que se actualiza sola continuamente.

## 6. Demostrar el balanceo de carga

Desde PowerShell:

```powershell
1..12 | ForEach-Object { (Invoke-RestMethod 'http://localhost:8080/api/status').instanceId }
```

Envía doce consultas y muestra los nombres de las instancias que responden. Con la configuración normal deberían aparecer `backend-1` y `backend-2`.

La página hace varias consultas al actualizarse, por lo que su última instancia visible puede repetirse. El comando anterior permite observar cada solicitud individual. No exige una alternancia perfecta si existe otro tráfico.

Puedes decir: **«Los clientes usan una sola dirección. Traefik distribuye las solicitudes entre dos ejecuciones del mismo backend, que comparten la información de PostgreSQL».**

## 7. Prueba general del proyecto

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test.ps1
```

El resultado final esperado es `tests 17`, `pass 17` y `fail 0`. Las pruebas crean cursos temporales y comprueban API, cupos, duplicados, idempotencia, permisos, salud y monitoreo. Retiran sus propios datos al terminar.

Algunas líneas pueden decir `error`, 500 o 503 porque una prueba verifica deliberadamente cómo se responde a fallos. Para saber si pasó, observa el resumen final. Si `fail` es mayor que cero, conserva el texto completo; no lo presentes como una prueba aprobada.

El reporte queda en `artifacts/tests-latest.txt`.

## 8. Prueba clave: cien estudiantes para diez cupos

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-concurrency.ps1
```

Lee estos campos en la salida:

| Campo | Valor esperado | Significado |
| --- | --- | --- |
| `sent` | 100 | Solicitudes enviadas |
| `confirmed` | 10 | Matrículas confirmadas |
| `full` | 90 | Rechazos por curso lleno |
| `capacity` | 10 | Capacidad del curso temporal |
| `enrolled` | 10 | Contador de PostgreSQL |
| `actual` | 10 | Filas de matrícula encontradas en PostgreSQL |

No aparecerá un curso nuevo permanente en tu catálogo: el script crea un curso de prueba y lo retira después. No utiliza cupos de los cursos que estás enseñando manualmente.

Puedes decir: **«Aunque llegan cien solicitudes concurrentes, PostgreSQL solo permite confirmar diez. El script comprueba tanto las respuestas como las filas reales de la base de datos».**

## 9. Entender Grafana

Abre el dashboard y, en el selector de tiempo de la parte superior, usa un rango reciente, por ejemplo **Last 15 minutes** para una prueba que acabas de ejecutar. Para ver los experimentos anteriores, amplía el rango o selecciona sus fechas. Activa una actualización de 5 segundos si no está seleccionada.

| Panel o concepto | Cómo interpretarlo |
| --- | --- |
| Instancias disponibles | Cantidad de backends a los que Prometheus pudo recoger métricas |
| Solicitudes por segundo / RPS | Cuántas solicitudes se procesan por segundo |
| Latencia media | Tiempo promedio de una solicitud |
| p95 | Aproximadamente el 95 % de los tiempos queda en ese valor o por debajo |
| Errores HTTP | Respuestas fallidas; incluye rechazos de negocio como 409 |
| Conexión PostgreSQL | Resultado de comprobar acceso a la base de datos |
| Memoria/CPU Node.js | Recursos del proceso de backend, no de todo Windows |
| Pool | Conexiones de cada backend con la base de datos |
| Comparaciones k6 | Último resultado guardado por escenario y número de réplicas |
| Anotaciones | Momentos de escala, inicio de carga, caída y recuperación |

Una lectura de `0.005 s` equivale a **5 ms**. Un cuarto de segundo equivale a **250 ms**. En las tablas exportadas la latencia está en milisegundos.

Las gráficas de tráfico necesitan solicitudes. Ejecuta una prueba y espera al menos dos recolecciones, unos 10–15 segundos. Si no hay actividad, una tasa puede estar en cero y un percentil puede mostrar `No data`; no implica automáticamente un fallo del sistema.

Los paneles de k6 conservan resultados guardados aunque el tráfico ya haya terminado. Los contadores de aplicación pueden incluir tráfico de varios ensayos y vuelven a cero al reiniciar el proceso; los reportes k6 corresponden a cada ejecución individual.

## 10. Demostrar la caída y recuperación

Deja Grafana abierto y ejecuta:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-failure.ps1
```

El script realiza automáticamente esta secuencia:

1. Deja dos réplicas configuradas.
2. Genera tráfico k6 durante 35 segundos.
3. Detiene `backend-2` mientras sigue llegando tráfico.
4. Espera a que el balanceador detecte su estado y comprueba respuestas desde `backend-1`.
5. Inicia nuevamente `backend-2` y comprueba que vuelva a atender.
6. Guarda resultados y observaciones.

El comando completo tarda más que los 35 segundos de carga porque también configura, espera y guarda evidencia. Mientras corre, puedes pulsar **Comprobar ahora** en la vista de estado. El intervalo con una sola instancia es breve; si no alcanzas a verlo, utiliza las gráficas y las observaciones guardadas.

En la ejecución registrada hubo **0,85 % de errores** durante toda la ventana, incluidos los del intervalo de detección. Tu resultado puede variar. Algunos errores son posibles antes de que el balanceador retire la instancia detenida.

Puedes decir: **«La caída de una réplica no detiene por completo la aplicación. Tras detectar el fallo, el balanceador usa la que sigue disponible y vuelve a utilizar la otra cuando se recupera. Esto no protege contra perder la única base de datos o el equipo completo».**

Si interrumpes una prueba y quieres regresar al estado habitual:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1
```

## 11. Demostrar una y tres réplicas

Para observar la configuración en la interfaz, ejecuta uno de estos comandos y después **Comprobar ahora**:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\set-replicas.ps1 -Replicas 1
```

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\set-replicas.ps1 -Replicas 3
```

El cambio puede interrumpir brevemente la aplicación mientras se reconfigura Traefik. Espera a que termine antes de continuar.

Para comparar rendimiento con condiciones iguales:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\compare.ps1 -Rounds 1 -DurationSeconds 20 -Vus 10
```

`Rounds 1` significa una medición con cada configuración; `DurationSeconds 20`, veinte segundos de carga por medición; `Vus 10`, diez clientes virtuales concurrentes que envían solicitudes repetidamente. No son diez solicitudes en total. El comando tarda más que 40 segundos por la preparación y exportación y restaura dos instancias al terminar.

Para el ensayo más completo ya realizado se usaron dos rondas. Las medias registradas fueron **184,69 RPS con una réplica** y **185,27 RPS con tres**. La diferencia fue pequeña. Para tu exposición di que probaste la escalabilidad y mediste el resultado; no afirmes que tres réplicas siempre son más rápidas.

## 12. Demostrar lentitud controlada

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-degradation.ps1 -DurationSeconds 20 -Vus 10 -DelayMs 250
```

Compara dos ejecuciones sobre la misma operación de lectura: una sin espera artificial y otra con 250 ms por solicitud. Usa dos réplicas. No retrasa todas las funciones de la aplicación ni cambia matrículas.

En los resultados registrados, la media pasó de **3,36 ms a 254,21 ms** y los RPS bajaron de **184,58 a 32,77**. Hubo cero errores HTTP en esas ejecuciones. Los valores de tu siguiente ensayo pueden variar.

Puedes decir: **«Una operación puede seguir respondiendo correctamente y, aun así, ser demasiado lenta. Con los mismos clientes, esperar más reduce cuántas solicitudes pueden completar por segundo».**

## 13. Qué significa idempotencia

Imagina que confirmas una matrícula, el servidor la guarda, pero se corta la respuesta. Si vuelves a enviar exactamente la misma operación con su clave, el sistema recupera la confirmación ya existente y no ocupa otro cupo.

Esto es diferente de intentar una matrícula nueva con otro identificador de operación para un estudiante que ya tiene ese curso: en ese caso se rechaza el duplicado. La restricción de duplicados y la idempotencia se complementan.

La suite de 17 pruebas incluye doce solicitudes simultáneas con una misma clave. Para comprobar además que la confirmación sobrevive al reinicio:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\restore.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-restart.ps1
```

El script prepara una matrícula temporal, reinicia ambos backends y verifica que el mismo reintento recupere el mismo registro. Retira sus propios datos al terminar. Para una primera exposición puedes explicar esta función sin ejecutar esta prueba adicional.

## 14. Guardar y encontrar resultados

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\export-results.ps1
```

Después abre la carpeta `artifacts` desde el Explorador. `results.csv` se puede abrir en Excel o importar con separador coma; `results.json` conserva los resúmenes con más detalle. Los archivos `baseline-*`, `failure-*`, `degradation-*` y `concurrency-*` identifican cada experimento; las fechas en sus nombres distinguen ejecuciones.

En los JSON, `error_rate` es una proporción: `0.0085` representa aproximadamente **0,85 %**, no 0,0085 %. `mean_ms` es la media, `p95_ms` el percentil 95 y `rps` las solicitudes por segundo.

`docs/RESULTADOS.md` contiene las tablas y conclusiones preparadas de la sesión de desarrollo. Exportar actualiza los archivos de `artifacts`; si quieres regenerar también ese documento con nuevos experimentos completos, ejecuta `node tests/generate-report.cjs`.

## 15. Qué tiene cada carpeta

| Ruta | Qué contiene | Cuándo la mostrarías |
| --- | --- | --- |
| `frontend/` | Página, estilos y comportamiento del navegador | Para explicar las tres vistas |
| `backend/src/` | API, validación, transacciones, métricas, salud y logs | Para explicar reglas y comunicación |
| `database/migrations/` | Tablas, restricciones, triggers y cambios del esquema | Para defender el control de cupos e idempotencia |
| `docker/` | Dockerfiles, Nginx, rutas Traefik y configuración de réplicas | Para explicar contenedores y balanceo |
| `monitoring/` | Prometheus, targets y dashboard Grafana | Para explicar de dónde salen las gráficas |
| `scripts/` | Comandos PowerShell de operación y experimentos | Para ejecutar la demostración |
| `tests/` | Pruebas automáticas y carga k6 | Para demostrar que se verifica el comportamiento |
| `docs/` | Guías, diagramas, metodología y conclusiones | Para estudiar y exponer |
| `artifacts/` | Resultados e inventarios de ejecuciones reales | Para mostrar evidencia |
| `compose.yaml` | Lista de servicios, redes, volúmenes y conexiones | Para enseñar la arquitectura desplegada |
| `.env` | Configuración local y contraseñas generadas | Solo para consultar tus credenciales |

## 16. Orden sugerido para tu exposición

1. **Problema:** muchos estudiantes intentan ocupar los mismos cupos.
2. **Arquitectura:** explica los componentes con la tabla y los diagramas de `ARQUITECTURA.md`.
3. **Aplicación:** registra una matrícula, muestra el decremento y el rechazo de duplicados.
4. **Distribución:** muestra las dos réplicas con el comando de doce consultas.
5. **Consistencia:** ejecuta la prueba de cien solicitudes para diez cupos.
6. **Observabilidad:** abre Grafana y explica RPS, latencia, p95 y errores.
7. **Resiliencia:** ejecuta la caída y recuperación bajo tráfico.
8. **Escala y lentitud:** muestra los resultados ya guardados; reproduce estos ensayos si el tiempo lo permite.
9. **Conclusión:** explica lo demostrado y los límites de usar una sola máquina y una sola base de datos.

Ensaya antes de la clase. No hace falta ejecutar todos los experimentos en vivo: tienes JSON, CSV y un informe de resultados para respaldar los que no quepan en el tiempo. `docs/DEMO.md` contiene un guion más breve de 12–15 minutos.

## 17. Apagar, recuperar o diagnosticar

Para terminar conservando matrículas:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop.ps1
```

Para volver a empezar utiliza `start.ps1`. Para recuperar dos instancias tras un experimento utiliza `restore.ps1`.

| Situación | Qué revisar |
| --- | --- |
| No abre localhost:8080 | Docker Desktop iniciado, comando de inicio terminado y `status.ps1` |
| PowerShell no encuentra el script | Ejecuta primero `Set-Location` con la carpeta de esta guía |
| No sabes la clave de Grafana | Abre `.env` y busca los campos `GRAFANA_ADMIN_*` |
| Grafana no muestra tráfico | Genera solicitudes, revisa el rango temporal y espera dos scrapes |
| Solo ves una réplica | Puede ser el escenario elegido; ejecuta `restore.ps1` |
| Matrícula duplicada en un ensayo | Usa un código ficticio nuevo o consulta el historial del anterior |
| No sabes por qué falla un backend | Ejecuta el comando de logs de abajo y conserva el mensaje completo |

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\logs.ps1 -Service backend-1
```

Ejecuta las pruebas secuencialmente. Para tu exposición no necesitas repetir `test-fresh-start.ps1`: comprueba una instalación vacía y crea tres volúmenes adicionales conservados. La limpieza definitiva de datos e imágenes es una tarea posterior, descrita en `REGISTRO_CAMBIOS_Y_LIMPIEZA.txt`; detener el proyecto es suficiente entre ensayos.

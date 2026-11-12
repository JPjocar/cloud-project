# Verificación ejecutada — 12 de noviembre de 2026

## Entorno

Se ejecutó directamente en Windows 11 Pro del equipo, en `C:\Users\jpjoc\Desktop\cloud_project`, con PowerShell 5.1.26100.9818. Node.js del host: 24.15.0; npm: 11.12.1; Git: 2.54.0.windows.1. Python no apareció en PATH y no fue necesario instalarlo.

Docker Desktop 4.79.0, Engine 29.5.3 y Compose 5.1.4 respondieron correctamente a `docker version`, `docker info` y `docker compose version` fuera de la sesión restringida. El contexto es `desktop-linux`, con kernel WSL2 y distribución `docker-desktop` en versión 2. No se modificó la configuración de Windows, WSL, Docker, PATH ni la política permanente de PowerShell.

Memoria: 15,25 GiB físicos y 7,38 GiB visibles para Docker. Antes del inicio había unos 2,40 GiB de RAM libre y 253,15 GiB libres en C:. Con el proyecto activo se midieron unos 1,67 GiB de RAM libre. Es una fotografía del equipo y de las aplicaciones abiertas, no una medición aislada del proyecto. Los contenedores del laboratorio sumaban aproximadamente 262 MiB en una muestra de `docker stats`; esto no incluye toda la sobrecarga de Windows, WSL2 o Docker Desktop.

El puerto 5432 ya estaba ocupado por un proceso del equipo. No se detuvo: el PostgreSQL del laboratorio no publica puertos. Los puertos 8080, 3000 y 9090 estaban libres antes del inicio y el laboratorio los vincula solo a loopback.

## Construcción y operación

- Se descargaron seis imágenes base y se construyeron las imágenes de frontend y backend mediante los Dockerfiles.
- Se aplicaron `001_schema.sql` y `002_seed.sql`. Los siguientes inicios comprobaron que ya estaban aplicadas, sin duplicar cursos.
- Se verificaron siete servicios en estado saludable y el trabajo `migrate` terminado con código 0.
- La configuración de Prometheus pasó `promtool check config` dentro de su contenedor.
- Nginx pasó `nginx -t` dentro de su contenedor.
- Los scripts PowerShell pasaron el analizador de sintaxis de Windows PowerShell 5.1.
- Se ejecutaron realmente los scripts de inicio, diagnóstico y pruebas. Las comprobaciones de estado/logs y el ciclo de parada/reinicio se registran en `artifacts/lifecycle.txt`.

Las imágenes están fijadas por digest. Versiones observadas: Node.js del contenedor 24.22.3, PostgreSQL 17.11, Nginx 1.28.3 y Traefik 3.6.25. Dependencias npm bloqueadas: Express 5.3.0, pg 8.23.1 y `@prometheus-io/client` 0.16.1. No se instalaron dependencias npm en Windows. `npm ci` informó cero vulnerabilidades en el momento de la construcción; no es un análisis de seguridad de todas las imágenes ni una garantía futura.

## Pruebas automatizadas

Última suite completa: **12 pruebas correctas, 0 fallidas**, sin omitidas ni canceladas. Evidencia: `artifacts/tests-latest.txt`.

| Comprobación | Resultado real |
| --- | --- |
| Frontend y recursos por Traefik | HTML, CSS y JS respondieron 200 |
| Conexión y balanceo | `/api/status` consultó PostgreSQL y devolvió ambas instancias en 12 solicitudes |
| Registro y consulta | Matrícula 201, consulta por ID y filtro válidos, cupo decrementado |
| Duplicado normalizado | Respuesta 409, sin consumir otro cupo |
| Entradas inválidas | JSON inválido y filtros mal escritos rechazados; recursos inexistentes devolvieron 404 |
| Concurrencia de estudiantes distintos | 40 solicitudes, 5 cupos: 5 confirmaciones y 35 rechazos; consulta SQL confirmó 5 filas y contador 5 |
| Duplicados concurrentes | 20 solicitudes idénticas: 1 confirmación, 19 rechazos y contador 1 |
| Protección SQL directa | La restricción única y el trigger protegieron cupos sin pasar por la API |
| Métricas reales | Ambos targets `up=1`, salud PostgreSQL en 1, éxitos/errores y duración presentes; 6 consultas adicionales incrementaron el contador |
| Grafana | Dashboard aprovisionado y datasource con health `OK` mediante su API |
| Validación de entradas | Normalización y rechazo de datos incorrectos antes de escribir |

Se corrigieron tres problemas durante la validación: Windows PowerShell 5.1 interpretaba el progreso de Docker en stderr como error al capturarlo; la API ignoraba una clave de filtro mal escrita; y la prueba de métricas podía tomar una muestra persistida anterior al reinicio como referencia. Ahora sincroniza la referencia con los contadores actuales de ambas instancias antes de verificar su incremento. Se repitió y aprobó la suite después de corregirlos. Se sustituyó además el paquete obsoleto `prom-client` por su sucesor oficial antes de la suite final.

Una consulta SQL posterior confirmó que los cinco cursos precargados conservaban sus capacidades originales, no había matrículas de prueba y no quedaban cursos `TEST-*`. Las pruebas posteriores pueden volver a incrementar las secuencias de ID; es un comportamiento normal de PostgreSQL y no afecta los cupos.

## Limitaciones y pendientes

No hubo navegador conectado: la comprobación visual de escritorio/móvil y la interacción de formulario no se ejecutaron. Se debe recorrer la [guía básica](GUIA_SECCION_1.md) manualmente para cerrar esa revisión. No se atribuyen capturas ni pruebas de navegador al trabajo realizado.

No se implementaron ni ejecutaron escenarios de caída/recuperación de réplicas, degradación artificial, pruebas k6 ni comparativas de una y tres instancias. Son parte de la sección 2, pendiente de autorización explícita. Tampoco se afirma alta disponibilidad del equipo físico o de la base de datos.

## Referencias técnicas consultadas

- [Bloqueos de filas en PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html).
- [Configuración de servicios mediante archivos en Traefik](https://doc.traefik.io/traefik/reference/dynamic-configuration/file/).
- [Configuración de Prometheus](https://prometheus.io/docs/prometheus/latest/configuration/configuration/).
- [Aprovisionamiento de Grafana](https://grafana.com/docs/grafana/latest/administration/provisioning/).
- [Cambio de nombre del cliente JavaScript de Prometheus](https://github.com/prometheus/client_js/blob/main/CHANGELOG.md).
- [Limpieza selectiva de caché de construcción](https://docs.docker.com/reference/cli/docker/buildx/prune/).

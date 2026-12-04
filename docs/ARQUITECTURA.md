# ResilienceLab: arquitectura y decisiones

La [imagen completa de la arquitectura](arquitectura-completa.png) representa los contenedores, las conexiones principales, los puertos, los volúmenes y el recorrido de una matrícula. Incluye la tercera réplica opcional y las herramientas temporales de pruebas. Es una vista de la configuración del proyecto, no una captura de su estado en ejecución. El archivo `generar-arquitectura.ps1` permite regenerarla localmente mediante System.Drawing de Windows.

## Problema

Una matrícula universitaria concentra solicitudes simultáneas sobre recursos limitados: los cupos de un curso. Si dos procesos leen el mismo cupo disponible y confirman sin coordinación, pueden sobreasignarlo. Una sola instancia también deja de atender solicitudes cuando se detiene. La solución debe distinguir consistencia de datos, distribución de tráfico y disponibilidad: replicar el backend no resuelve por sí solo la disponibilidad de la base de datos ni la del equipo físico.

## Objetivos

El objetivo general es construir y verificar localmente una arquitectura distribuida de matrícula con balanceo, persistencia, monitoreo y experimentos reproducibles. Los objetivos específicos son evitar sobrecupos y duplicados; permitir reintentos idempotentes entre instancias; operar con una, dos o tres réplicas; medir solicitudes por segundo, media, p95 y errores; observar una caída y recuperación bajo tráfico; y explicar los resultados y sus límites mediante evidencia exportable.

## Componentes

```mermaid
flowchart LR
  U[Estudiante / expositor] -->|HTTP localhost:8080| T[Traefik]
  T -->|Archivos web| F[Nginx / HTML CSS JS]
  T -->|API, round robin| B1[Express backend-1]
  T --> B2[Express backend-2]
  T --> B3[Express backend-3 opcional]
  B1 --> DB[(PostgreSQL)]
  B2 --> DB
  B3 --> DB
  P[Prometheus] -->|Scrape directo /metrics| B1
  P --> B2
  P --> B3
  G[Grafana] -->|PromQL| P
  PS[Scripts PowerShell] -->|Configura y controla| T
  PS --> K[k6 en contenedor]
  K -->|Carga local| T
```

Se conserva el stack de la sección 1. No hay Kubernetes, Redis, colas ni servicios cloud. El backend se divide en rutas HTTP (`app.js`), reglas de matrícula (`enrollments.js`), consultas de cursos (`courses.js`), conexión (`db.js`), métricas (`metrics.js`), configuración y sondeo (`config.js`) y logs (`logger.js`). Nginx sirve archivos estáticos; la interfaz usa JavaScript sin framework y recursos locales.

## Despliegue Docker

```mermaid
flowchart TB
  subgraph W[Windows 11 + Docker Desktop sobre WSL2]
    Browser[Navegador del equipo]
    subgraph N[Red Docker resiliencelab_lab]
      T[Traefik puerto interno 80]
      F[Nginx 80]
      B1[backend-1 3000]
      B2[backend-2 3000 perfil extra]
      B3[backend-3 3000 perfil extra]
      DB[(PostgreSQL 5432)]
      M[Migraciones - termina con codigo 0]
      P[Prometheus 9090]
      G[Grafana 3000]
      K[k6 / contenedor temporal]
    end
    Browser -->|127.0.0.1:8080| T
    Browser -->|127.0.0.1:3000| G
    Browser -->|127.0.0.1:9090| P
    T --> F
    T --> B1 & B2 & B3
    B1 & B2 & B3 --> DB
    M --> DB
    DB --> V1[(postgres_data)]
    P --> V2[(prometheus_data)]
    G --> V3[(grafana_data)]
    K --> T
  end
```

No se publican PostgreSQL ni puertos individuales de backend. Cada réplica utiliza la misma imagen y un `INSTANCE_ID` distinto. Los scripts seleccionan explícitamente los servicios y actualizan las rutas y los targets de monitoreo. Esta solución mantiene visible la topología para una exposición y evita conceder a Traefik acceso al socket de Docker. No es descubrimiento automático de una cantidad arbitraria de réplicas.

`start.ps1 -Replicas N` genera la configuración correspondiente, espera los servicios, reinicia Traefik para asegurar que lea el archivo en Windows y detiene las instancias excedentes. Esa reconfiguración puede producir una breve interrupción. La prueba de caída utiliza una topología ya estable: no ejecuta escalado durante la medición. Prometheus detecta cambios en su lista de targets mediante `file_sd`.

## Secuencia de matrícula e idempotencia

```mermaid
sequenceDiagram
  actor E as Estudiante
  participant UI as Navegador
  participant T as Traefik
  participant B as Cualquier replica Express
  participant DB as PostgreSQL
  E->>UI: Confirmar matricula
  UI->>T: POST /api/enrollments + Idempotency-Key
  T->>B: Distribuir solicitud
  B->>B: Validar y normalizar datos
  B->>DB: BEGIN
  B->>DB: Advisory lock transaccional por clave
  B->>DB: Buscar respuesta previa y comparar hash
  alt Clave confirmada y mismos datos
    DB-->>B: Respuesta guardada
    B->>DB: COMMIT
    B-->>UI: 201, mismo registro, replayed=true
  else Clave usada con otros datos
    B->>DB: ROLLBACK
    B-->>UI: 409 IDEMPOTENCY_CONFLICT
  else Solicitud nueva
    B->>DB: lock_course(id), SELECT FOR UPDATE
    B->>DB: Comprobar duplicado
    B->>DB: INSERT matricula
    DB->>DB: Trigger reserva cupo con UPDATE condicionado
    alt Cupo disponible y sin duplicado
      B->>DB: Guardar respuesta idempotente
      B->>DB: COMMIT
      B-->>UI: 201, matricula confirmada
    else Sin cupos o duplicada
      B->>DB: ROLLBACK
      B-->>UI: 409, rechazo de negocio
    end
  end
```

El hash SHA-256 se calcula sobre los datos normalizados. El advisory lock por clave serializa reintentos incluso cuando llegan a diferentes procesos. La respuesta y la matrícula se guardan en la misma transacción; no existe una confirmación idempotente sin matrícula ni una matrícula confirmada cuya respuesta quede fuera de esa transacción. Solo se guardan operaciones exitosas. Una clave asociada a un fallo no queda reservada permanentemente.

La clave es opcional para mantener la API original, pero la interfaz la envía. Un reintento durante la misma sesión de página conserva la clave mientras el cuerpo no cambie. Al recargar la página esa memoria se pierde; la restricción por estudiante y curso sigue protegiendo contra duplicados. La respuesta conserva el mismo registro de matrícula, aunque `instanceId` y `replayed` describan el proceso que responde al reintento. El MVP no ofrece un sistema de autenticación de estudiantes.

## Base de datos y consistencia

| Tabla | Función y restricciones |
| --- | --- |
| `courses` | Código único, capacidad positiva, contador entre cero y capacidad |
| `enrollments` | Estudiante normalizado, curso existente, unicidad estudiante/curso, inmutable |
| `idempotency_requests` | Clave primaria, hash y respuesta confirmada; referencia al curso |
| `schema_migrations` | Registro de migraciones ya aplicadas |
| `lab_runs` | Resúmenes reales exportados de k6, escenario y número de réplicas |
| `lab_events` | Hechos del experimento con fecha de PostgreSQL |

`lock_course()` encapsula un bloqueo de fila mediante `SELECT FOR UPDATE`. Se ejecuta con privilegios del propietario y un `search_path` fijado; solo el rol API autorizado puede invocarlo. Así, la API puede coordinar las matrículas sin obtener permiso directo de modificar `courses`.

El trigger de inserción hace un incremento condicionado a `enrolled < capacity`. PostgreSQL bloquea la fila y reevalúa la condición al terminar una espera concurrente. La restricción única y la transacción revierten todo el incremento cuando falla un insert. Un trigger libera cupos al eliminar matrículas de prueba; la API no tiene permiso de borrado. Las pruebas SQL directas verifican también la protección fuera de Express. Un administrador de base de datos conserva poder para modificar el esquema: estas garantías presuponen que no altera los invariantes manualmente.

Las migraciones antiguas se conservaron. Las nuevas crean las tablas de idempotencia, experimentos y eventos, endurecen funciones y añaden el bloqueo autorizado. El migrador toma un advisory lock y aplica cada archivo pendiente dentro de una transacción. Configura además el rol de la API desde una contraseña local generada en `.env`. Las secuencias pueden tener saltos tras transacciones revertidas; un salto no representa una matrícula perdida.

## Conexiones, salud y errores

Cada réplica tiene un pool configurable mediante `PGPOOL_MAX` (10 por defecto). Con tres procesos hay hasta 30 conexiones del backend, además de migración, pruebas y administración. Existen límites de conexión, consultas y transacciones inactivas; las conexiones se liberan en `finally` y se descartan si no puede completarse un rollback.

`/live` comprueba que el proceso responde. `/ready` consulta la base de datos y su esquema; `/health` conserva compatibilidad. Traefik y Docker usan readiness. Un backend puede estar vivo y no estar preparado para tráfico si PostgreSQL falla. `/api/system` comprueba cada instancia configurada con un timeout acotado y muestra la hora de la observación: no infiere disponibilidad a partir de una cantidad escrita en configuración.

Los errores de validación son 400, los recursos inexistentes 404, los conflictos de negocio/idempotencia 409, la indisponibilidad reconocida 503 y los fallos internos 500. Los logs JSON registran fecha, instancia, ruta normalizada, método, estado, duración y un request ID generado por el servidor. No registran contraseñas, tokens ni cuerpos con estudiantes. Las métricas no usan nombres de estudiantes ni identificadores de matrícula como etiquetas.

## Seguridad básica

La API usa un rol sin superusuario, creación de bases ni roles; no tiene DDL, borrado ni UPDATE directo sobre cupos. El migrador y los contenedores de pruebas son herramientas administrativas locales y sí usan el propietario: no se exponen como API pública. Los backends corren como usuario `node`, con sistema de archivos de solo lectura, capacidades Linux eliminadas y `no-new-privileges`.

Las contraseñas y `LAB_TOKEN` se guardan en `.env`, ignorado por Git y excluido del contexto de construcción. El retraso artificial se limita a una operación de lectura, requiere `X-Lab-Token` y acepta solo 0–1000 ms por solicitud. No altera globalmente la configuración de los procesos. Nginx configura CSP, protección contra detección de tipos y restricciones de origen para scripts. Los puertos del host solo escuchan en loopback. No se cambió el firewall ni Windows.

## Resiliencia, límites y cuellos de botella

Traefik consulta `/ready` cada 2 segundos con timeout de 1 segundo. Cuando se detiene una réplica hay un intervalo de detección en que alguna petición puede fallar. Tras converger, las réplicas restantes siguen atendiendo; cuando la instancia recupera readiness vuelve al balanceo. No se añadió reintento automático de escrituras en el proxy para ocultar errores: el cliente controla sus reintentos con idempotencia.

`unless-stopped` puede reiniciar procesos que terminan inesperadamente, pero una parada intencional requiere iniciarlos otra vez. Un estado Docker `unhealthy` no provoca por sí mismo un reinicio. PostgreSQL, Traefik, el host y el disco son puntos únicos de fallo. No hay replicación de la base de datos, failover del equipo, TLS ni autenticación universitaria. El bloqueo por curso serializa sus matrículas: garantiza consistencia a costa de rendimiento en un curso muy solicitado. Aumentar réplicas no elimina ese cuello de botella ni los límites de CPU, memoria, conexiones o I/O de un solo portátil.

## Despliegue empresarial o cloud conceptual

La misma separación puede trasladarse a varias máquinas o a contenedores administrados: frontend estático en almacenamiento/CDN, balanceador de entrada, réplicas del backend sin estado y PostgreSQL administrado o replicado. Harían falta autenticación institucional, TLS, gestión externa de secretos, segmentación de red, copias de seguridad con restauración probada, límites de tráfico y observabilidad centralizada. Una solución de alta disponibilidad debe colocar componentes en dominios de fallo independientes y resolver la recuperación de PostgreSQL. Esa migración no fue implementada y no se utilizó ningún proveedor de pago.

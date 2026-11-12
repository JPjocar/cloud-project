# PROYECTO: RESILIENCELAB

## Rol del agente

Actúa como un ingeniero de software senior, arquitecto de sistemas distribuidos, especialista en Docker y DevOps, y desarrollador full-stack.

Tu misión es desarrollar un proyecto universitario funcional, bien estructurado, documentado y verificable llamado **ResilienceLab**.

Debes trabajar directamente sobre los archivos del proyecto, ejecutar comandos, instalar dependencias cuando corresponda, probar el sistema y corregir errores. No te limites a proporcionar ejemplos de código o instrucciones teóricas.

**IMPORTANTE: El proyecto está dividido en dos secciones. Primero debes ejecutar exclusivamente la SECCIÓN 1. No avances a la SECCIÓN 2 hasta que yo escriba explícitamente: "EJECUTA LA SECCIÓN 2".**

---

# CONTEXTO GENERAL

## Proyecto

**ResilienceLab: plataforma de matrícula universitaria distribuida con balanceo de carga, monitoreo, escalabilidad y tolerancia a fallos utilizando Docker.**

Se desarrolla para el curso universitario Servicios Cloud.

Los temas académicos que debe demostrar son:

- Arquitecturas distribuidas.
- Contenedores y Docker.
- Comunicación entre servicios.
- Escalabilidad horizontal.
- Balanceo de carga.
- Tolerancia a fallos y resiliencia.
- Monitoreo de aplicaciones.
- Confiabilidad y consistencia de datos.
- Diseño de soluciones empresariales.

El proyecto se ejecutará localmente y no debe depender de Google Cloud, AWS, Azure ni servicios de pago.

La idea principal es desarrollar una aplicación sencilla de matrícula universitaria y utilizarla para demostrar cómo se comporta un sistema cuando recibe solicitudes simultáneas, aumenta el tráfico o falla uno de sus componentes.

## Mi entorno

Utilizo Windows 11 y tengo instalados, al menos según mi conocimiento:

- Docker Desktop.
- Python.
- Node.js.

No sé si todas las herramientas están correctamente configuradas ni si tienen las versiones necesarias.

### Verificación obligatoria del entorno

Antes de desarrollar:

1. Detecta si realmente estás ejecutándote en mi Windows local o en un entorno remoto.
2. Si estás en un entorno remoto, indícalo claramente. No afirmes haber comprobado programas de mi Windows si no puedes acceder a ellos.
3. Comprueba las versiones y el funcionamiento de Docker, Docker Compose, Node.js, npm, Python, Git y PowerShell.
4. Comprueba que Docker Engine está funcionando mediante `docker info` y `docker version`.
5. Comprueba si Docker Desktop utiliza correctamente WSL2 cuando corresponda.
6. Identifica incompatibilidades, problemas de PATH, conflictos de puertos y limitaciones del equipo.
7. Revisa si existe suficiente memoria RAM y espacio disponible. Si no puedes obtener esos datos, informa la limitación.
8. Instala únicamente las herramientas que realmente falten y sean necesarias.

Para instalaciones, utiliza fuentes oficiales y preferentemente Windows Package Manager (`winget`).

**Solicita mi autorización antes de instalar programas, usar permisos de administrador, habilitar características de Windows, reiniciar el sistema o modificar configuraciones importantes.**

No reinstales herramientas que ya funcionen.

Prioriza ejecutar las dependencias del proyecto dentro de Docker, evitando instalaciones globales innecesarias.

Crea un archivo `scripts/check-env.ps1` que permita repetir las comprobaciones.

Todo el proyecto debe tener instrucciones compatibles con Windows 11 y PowerShell. Evita depender exclusivamente de comandos Bash.

## Tecnologías

Utiliza preferentemente:

- Node.js LTS y Express para el backend.
- JavaScript para simplificar el mantenimiento.
- PostgreSQL para persistencia.
- Docker y Docker Compose para contenedores.
- Traefik como proxy inverso y balanceador.
- Prometheus para métricas.
- Grafana para visualización.
- k6 para pruebas de carga, ejecutado en un contenedor.

Puedes añadir bibliotecas pequeñas y justificadas.

No introduzcas Kubernetes, Redis, microservicios adicionales ni herramientas complejas si todavía no son necesarias.

Mantén la arquitectura modular, con componentes separados y configuraciones reproducibles.

## Reglas generales

- Escribe código real, completo y funcional.
- Utiliza versiones estables y compatibles.
- Evita código innecesariamente complejo.
- No dejes funciones simuladas que aparenten funcionar.
- No uses datos de producción ni credenciales reales.
- Configura variables de entorno adecuadamente.
- No incluyas contraseñas reales en el repositorio.
- Utiliza nombres claros y estructura profesional.
- Prioriza que el proyecto funcione antes de agregar características secundarias.
- No elimines archivos existentes sin revisar su contenido.
- Ejecuta pruebas y corrige los errores encontrados.
- No afirmes que una prueba pasó si no la ejecutaste.
- Si una operación necesita permisos o intervención humana, informa exactamente lo que falta.
- No cambies la arquitectura acordada sin justificarlo.
- Trabaja de forma autónoma dentro del alcance autorizado.
- Documenta las decisiones importantes.

---

# SECCIÓN 1 — CONSTRUIR EL MVP FUNCIONAL

**ESTADO: EJECUTAR PRIMERO**

## Objetivo

Construir una versión inicial de ResilienceLab que demuestre, de forma sencilla, los conceptos principales de arquitectura distribuida.

Debe funcionar completamente en Windows 11 mediante Docker Desktop.

Al finalizar esta sección quiero tener una pequeña aplicación que pueda abrir en el navegador, utilizar y demostrar.

No busco todavía una interfaz extremadamente elaborada. Prioriza funcionamiento, arquitectura y facilidad de ejecución.

## 1. Estructura del proyecto

Organiza el código con una estructura similar a:

- `backend/`: API y reglas de negocio.
- `frontend/`: interfaz web.
- `database/`: inicialización y migraciones de PostgreSQL.
- `docker/`: configuraciones de los contenedores.
- `monitoring/`: configuración de Prometheus y Grafana.
- `scripts/`: automatización mediante PowerShell.
- `tests/`: pruebas automatizadas.
- `docs/`: documentación.
- `compose.yaml`: definición de servicios.
- `.env.example`: variables configurables.
- `README.md`: instrucciones para ejecutar el proyecto.

Puedes ajustar la estructura si existe una alternativa más sencilla y justificada.

## 2. Aplicación de matrícula universitaria

Desarrolla una interfaz web que permita:

- Consultar cursos disponibles.
- Mostrar nombre, código, capacidad y cupos restantes.
- Registrar una matrícula simulada indicando estudiante y curso.
- Consultar el resultado de la matrícula.
- Mostrar mensajes claros cuando no quedan cupos.
- Consultar las matrículas registradas.
- Mostrar qué instancia de backend atendió una solicitud, con fines demostrativos.

Utiliza datos ficticios y precarga varios cursos.

La interfaz debe ser limpia, responsive y fácil de utilizar.

## 3. Backend y PostgreSQL

Implementa una API REST con Express y PostgreSQL.

Incluye endpoints para consultar cursos, matricular estudiantes, consultar matrículas y obtener el estado del servicio.

Implementa validaciones básicas y manejo correcto de errores.

Es obligatorio que PostgreSQL controle la asignación de cupos mediante operaciones atómicas o transacciones.

**Nunca debe ser posible confirmar más matrículas que los cupos disponibles, incluso si se reciben solicitudes simultáneas.**

Evita matrículas duplicadas del mismo estudiante en un mismo curso mediante restricciones de base de datos.

Incluye migraciones y datos iniciales reproducibles.

## 4. Docker y balanceo

Crea los Dockerfiles y el archivo Docker Compose.

El sistema debe incluir:

- Aplicación frontend.
- Backend.
- PostgreSQL.
- Traefik.
- Prometheus.
- Grafana.

Permite iniciar dos réplicas del backend.

Configura Traefik para distribuir solicitudes entre ellas sin conflictos de puertos.

Las réplicas deben ser independientes y compartir únicamente la información persistida en PostgreSQL.

Agrega comprobaciones de salud y configuración básica de reinicio cuando corresponda.

No atribuyas a Docker Compose capacidades que no tiene, como recuperación completa ante la pérdida del equipo físico.

## 5. Monitoreo inicial

Implementa métricas reales de la aplicación mediante Prometheus.

Como mínimo:

- Número de solicitudes.
- Solicitudes exitosas y fallidas.
- Duración de solicitudes.
- Estado de salud del backend.

Prepara un dashboard básico de Grafana y configura su aprovisionamiento automático.

No quiero crear paneles manualmente cada vez que inicie el proyecto.

Verifica que las métricas correspondan a eventos reales y no a números inventados.

## 6. Demostración básica

Prepara una demostración con la que pueda:

1. Iniciar todos los contenedores.
2. Abrir la aplicación en el navegador.
3. Consultar cursos.
4. Matricular estudiantes.
5. Comprobar que los cupos disminuyen.
6. Observar respuestas de distintas réplicas.
7. Abrir Grafana y observar métricas.
8. Ejecutar una pequeña prueba de concurrencia.
9. Verificar que no se asignan cupos adicionales cuando el curso está lleno.

Incluye un script de prueba sencillo, preferentemente automatizado.

## 7. Scripts para Windows

Crea scripts PowerShell para:

- Comprobar el entorno.
- Iniciar el proyecto.
- Consultar el estado.
- Ejecutar las pruebas.
- Mostrar logs.
- Detener el proyecto.

Haz que cada script produzca mensajes claros.

Documenta cómo abrir PowerShell en la carpeta correcta y ejecutar los comandos.

No obligues a cambiar permanentemente la política de ejecución de PowerShell.

## 8. Pruebas obligatorias

Ejecuta y verifica:

- Compilación o construcción de las imágenes Docker.
- Inicio de los servicios.
- Conexión del backend con PostgreSQL.
- Funcionamiento de los endpoints.
- Registro correcto de matrículas.
- Rechazo de reservas sin cupos.
- Protección ante matrículas duplicadas.
- Prueba básica de concurrencia.
- Comunicación con Traefik.
- Recolección real de métricas.

Corrige los errores que detectes.

Si no puedes ejecutar Docker por limitaciones de tu entorno, ejecuta las pruebas que sean posibles y documenta exactamente cuáles faltan.

## 9. Criterios de finalización de la sección 1

No consideres terminada esta sección hasta disponer de:

- Aplicación funcional.
- API y base de datos conectadas.
- Dos réplicas de backend detrás de Traefik.
- Control de concurrencia en las matrículas.
- Contenedores configurados.
- Dashboard básico de Grafana.
- Scripts para Windows.
- Pruebas automatizadas.
- README con instrucciones claras.

Al terminar, muestra:

1. Archivos creados.
2. Arquitectura implementada.
3. Comandos exactos para iniciar el proyecto.
4. Direcciones locales de aplicación, Grafana y Prometheus.
5. Pruebas ejecutadas y sus resultados.
6. Problemas encontrados y limitaciones.
7. Qué queda pendiente para la sección 2.

**DETENTE AQUÍ. NO IMPLEMENTES LA SECCIÓN 2 TODAVÍA.**

---

# SECCIÓN 2 — MEJORAS, RESILIENCIA Y PRESENTACIÓN PROFESIONAL

**ESTADO: NO EJECUTAR HASTA MI AUTORIZACIÓN**

Esta sección se ejecutará únicamente cuando escriba: **"EJECUTA LA SECCIÓN 2"**.

Antes de modificar el código, revisa completamente la implementación existente y verifica que la sección 1 siga funcionando.

No vuelvas a crear el proyecto desde cero.

## Objetivo

Convertir ResilienceLab en una plataforma universitaria de demostración técnica de nivel medio-alto, con pruebas reproducibles y resultados medibles.

El objetivo no es construir un sistema comercial de matrículas, sino una arquitectura distribuida bien diseñada que permita investigar escalabilidad, disponibilidad y resiliencia.

## 1. Mejoras de arquitectura

Revisa y mejora:

- Separación entre capas de aplicación.
- Manejo de conexiones a PostgreSQL.
- Configuración de réplicas.
- Health checks y readiness checks.
- Manejo de errores.
- Logs estructurados.
- Variables de entorno.
- Seguridad básica entre servicios.
- Gestión de solicitudes duplicadas mediante claves de idempotencia.
- Concurrencia y transacciones.

Mantén una arquitectura sencilla y comprensible.

## 2. Escalabilidad horizontal

Implementa y documenta la ejecución del backend con una y tres réplicas.

Diseña pruebas comparables que permitan medir:

- Solicitudes por segundo.
- Latencia media.
- Percentil 95 de latencia.
- Porcentaje de errores.
- Consumo de CPU y memoria, cuando sea posible medirlo correctamente.

Usa k6 dentro de Docker y genera scripts reproducibles.

Las pruebas deben utilizar condiciones equivalentes y registrar los resultados reales.

No inventes mejoras de rendimiento ni afirmes que tres réplicas siempre serán más rápidas que una.

## 3. Simulación de fallos

Implementa un módulo o conjunto de scripts para ejecutar pruebas controladas de resiliencia.

Como mínimo:

**Escenario A: caída de una réplica**

Mientras existen solicitudes activas, interrumpe intencionalmente una instancia de backend y comprueba cómo se comporta el balanceador.

**Escenario B: recuperación**

Comprueba que una instancia puede volver a funcionar y recibir tráfico.

**Escenario C: alta concurrencia**

Simula más solicitudes de matrícula que cupos disponibles y verifica la consistencia.

**Escenario D: degradación del servicio**

Simula un retraso controlado en una operación no destructiva y mide su impacto sobre la latencia y los errores.

Utiliza exclusivamente pruebas locales, autorizadas y datos ficticios.

No ejecutes pruebas destructivas contra servicios externos.

No borres volúmenes persistentes ni información de trabajo sin mi autorización.

## 4. Monitoreo avanzado

Amplía Prometheus y Grafana para visualizar:

- Solicitudes por segundo.
- Latencia media y p95.
- Errores HTTP.
- Disponibilidad de las instancias.
- Consumo de recursos, si existe un exportador confiable.
- Comparación de resultados entre escenarios.
- Eventos de fallo y recuperación.

Genera un dashboard claro, coherente y preconfigurado.

Evita dashboards decorativos con métricas falsas.

## 5. Interfaz web mejorada

Mejora el frontend manteniendo una experiencia sencilla.

Quiero una interfaz moderna, profesional y responsive.

Debe incluir:

- Vista de matrícula.
- Vista administrativa de cursos y cupos.
- Vista de estado del sistema.
- Indicadores básicos de disponibilidad.
- Información sobre réplicas activas cuando sea posible obtenerla correctamente.
- Enlaces al monitoreo técnico.

La interfaz debe presentar correctamente estados de carga, errores y operaciones exitosas.

No implementes animaciones innecesarias ni funciones que compliquen la estabilidad del proyecto.

## 6. Automatización y pruebas

Prepara scripts PowerShell que permitan ejecutar de manera sencilla:

- Prueba con una réplica.
- Prueba con tres réplicas.
- Prueba de concurrencia.
- Prueba de caída de una réplica.
- Restauración del estado normal del sistema.
- Exportación de resultados.

Genera resultados en CSV o JSON para su posterior análisis.

Intenta automatizar las pruebas de integración y documenta cómo ejecutarlas.

Los scripts deben ser seguros y actuar únicamente sobre los recursos de este proyecto.

## 7. Documentación académica

Crea documentación completa dentro de `docs/`.

Incluye:

1. Descripción del problema.
2. Objetivos generales y específicos.
3. Arquitectura de la solución.
4. Diagrama de componentes en Mermaid.
5. Diagrama de secuencia de matrícula.
6. Diagrama del despliegue Docker.
7. Explicación del balanceo de carga.
8. Diseño de la base de datos.
9. Estrategia de consistencia y concurrencia.
10. Estrategias de resiliencia.
11. Metodología de pruebas.
12. Resultados medidos.
13. Limitaciones.
14. Conclusiones sustentadas en resultados.

Explica también cómo podría desplegarse conceptualmente esta arquitectura en un centro de datos empresarial o en un proveedor cloud.

No es necesario implementar esa migración.

## 8. Preparación de la exposición

Crea un archivo `docs/DEMO.md` con una demostración paso a paso.

La exposición debe permitir:

1. Mostrar la aplicación funcionando.
2. Explicar la arquitectura.
3. Enseñar los contenedores activos.
4. Mostrar el balanceo de carga.
5. Ejecutar una prueba de concurrencia.
6. Provocar la caída controlada de una réplica.
7. Observar el comportamiento del sistema.
8. Recuperar el funcionamiento normal.
9. Mostrar los resultados en Grafana.
10. Explicar las conclusiones y limitaciones.

Prepara un guion de exposición entendible para estudiantes universitarios.

## 9. Pruebas finales de calidad

Antes de finalizar:

- Ejecuta las pruebas automatizadas.
- Verifica que todos los servicios puedan iniciarse desde cero.
- Comprueba que las métricas funcionen.
- Comprueba que los scripts sean compatibles con PowerShell.
- Revisa posibles problemas de seguridad.
- Valida la consistencia de la base de datos.
- Revisa manejo de errores.
- Identifica posibles cuellos de botella.
- Confirma que los resultados de las pruebas sean reales.
- Verifica que la documentación coincida con el código.
- Evita introducir características que no estén terminadas.

Si algún requisito no puede completarse, no lo ocultes: explica el motivo y ofrece una alternativa razonable.

## 10. Resultado final esperado

Quiero recibir un proyecto completo y reproducible que pueda ejecutarse localmente en Windows 11 con Docker Desktop.

Debe tener código organizado, scripts, pruebas, monitoreo, documentación y una demostración funcional de arquitectura distribuida.

No necesito una plataforma de producción ni garantías de disponibilidad del 100 %.

Necesito un proyecto universitario técnicamente riguroso, visualmente presentable y defendible durante la semana 18.

El proyecto debe demostrar de manera práctica los conocimientos de Servicios Cloud sin requerir servicios cloud de pago.

---

# INSTRUCCIONES FINALES PARA EL AGENTE

Trabaja con autonomía, pero respeta estrictamente el alcance de cada sección.

No te detengas después de crear solamente la estructura de carpetas o explicar cómo se desarrollaría. Debes crear los archivos, escribir la implementación y ejecutar las verificaciones disponibles.

No des por completada una función que solo existe en un archivo pero no ha sido probada.

Antes de instalar herramientas o modificar configuraciones importantes del sistema operativo, solicita autorización.

Si detectas problemas de Docker o Windows, diagnostícalos y propón una solución concreta.

Mantén siempre operativo el proyecto conforme avances.

**ORDEN ACTUAL: EJECUTA ÚNICAMENTE LA SECCIÓN 1. AL TERMINAR, ESPERA MI INDICACIÓN PARA CONTINUAR CON LA SECCIÓN 2.**
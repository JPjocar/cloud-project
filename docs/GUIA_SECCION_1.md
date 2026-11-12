# Demostración básica de la sección 1

1. Desde PowerShell en la raíz, ejecuta `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start.ps1`.
2. Abre http://localhost:8080. Muestra los cinco cursos, sus capacidades y sus cupos.
3. Pulsa **Seleccionar** en Servicios Cloud. Escribe el código ficticio `EST-DEMO-001` y el nombre `Alex Rivera`. Confirma la matrícula.
4. Observa el número de matrícula en el mensaje, el decremento del cupo y el registro en la tabla. Si ya usaste ese código y curso en otra demostración, cambia el código.
5. Repite la solicitud del mismo estudiante y curso. La API debe informar que ya tiene matrícula. El cupo no vuelve a disminuir.
6. Pulsa **Actualizar** varias veces y observa la línea «Última respuesta». Puedes verificar las dos instancias con el siguiente comando, sin modificar datos:

```powershell
1..10 | ForEach-Object {
    (Invoke-RestMethod 'http://localhost:8080/api/status').instanceId
}
```

7. Abre http://localhost:3000/d/resiliencelab-mvp e inicia sesión con los valores de `.env`. Espera al menos dos scrapes (unos 10 segundos) después de generar tráfico. Muestra solicitudes, duraciones, salud y las dos instancias. Los rechazos por cupo o duplicados aparecen como respuestas fallidas HTTP 409.
8. Ejecuta `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\test.ps1`. La suite envía 40 matrículas concurrentes a un curso temporal de 5 cupos, verifica 5 confirmaciones y 35 rechazos y retira sus datos temporales. También verifica unicidad, balanceo, salud y monitoreo. El archivo `artifacts/tests-latest.txt` conserva el resultado.
9. Para demostrar visualmente un curso lleno, el curso Laboratorio de concurrencia tiene 5 cupos: registra 5 estudiantes distintos. La tarjeta pasará a «Sin cupos» y el selector lo deshabilitará. La prueba automatizada verifica además el rechazo de la API ante un intento adicional.
10. Termina con `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop.ps1`. Los datos quedan guardados para la próxima ejecución.

Esta guía corresponde al MVP. No incluye detener réplicas, fallos controlados ni comparaciones de rendimiento: esas actividades pertenecen a la sección 2.

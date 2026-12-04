# Diagrama local reproducible. Solo utiliza System.Drawing de Windows.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$outputPath = Join-Path $PSScriptRoot 'arquitectura-completa.png'
$bitmap = New-Object Drawing.Bitmap 4000,3320
$g = [Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([Drawing.ColorTranslator]::FromHtml('#F6F8FA'))
$green='#16745B'; $blue='#3263A1'; $purple='#8050AB'; $orange='#B17718'; $gray='#7A838C'

function Text-At([string]$Value,[float]$X,[float]$Y,[float]$W,[float]$H,[float]$Size=27,[string]$Color='#263C45',[bool]$Bold=$false) {
    $fontStyle = if ($Bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
    $font = New-Object Drawing.Font 'Segoe UI',$Size,$fontStyle,([Drawing.GraphicsUnit]::Pixel)
    $brush = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($Color))
    $rect = New-Object Drawing.RectangleF $X,$Y,$W,$H
    $g.DrawString($Value,$font,$brush,$rect)
    $font.Dispose(); $brush.Dispose()
}
function Panel([float]$X,[float]$Y,[float]$W,[float]$H,[string]$Fill,[string]$Stroke='#D7E2E7',[float]$Width=2,[bool]$Dashed=$false) {
    $brush=New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($Fill))
    $pen=New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($Stroke)),$Width
    if($Dashed){$pen.DashStyle=[Drawing.Drawing2D.DashStyle]::Dash}
    $path=New-Object Drawing.Drawing2D.GraphicsPath
    $r=24
    $path.AddArc($X,$Y,$r,$r,180,90); $path.AddArc(($X+$W-$r),$Y,$r,$r,270,90)
    $path.AddArc(($X+$W-$r),($Y+$H-$r),$r,$r,0,90); $path.AddArc($X,($Y+$H-$r),$r,$r,90,90)
    $path.CloseFigure()
    $g.FillPath($brush,$path); $g.DrawPath($pen,$path)
    $path.Dispose(); $pen.Dispose(); $brush.Dispose()
}
function Card([float]$X,[float]$Y,[float]$W,[float]$H,[string]$Title,[string]$Body,[string]$Accent,[string]$Fill='#FFFFFF',[bool]$Dashed=$false) {
    Panel $X $Y $W $H $Fill $Accent 3 $Dashed
    Text-At $Title ($X+26) ($Y+20) ($W-52) 48 33 $Accent $true
    Text-At $Body ($X+26) ($Y+78) ($W-52) ($H-87) 24
}
function Arrow([object[]]$Coordinates,[string]$Color,[bool]$Dashed=$false,[float]$Width=4) {
    $points = New-Object 'Drawing.PointF[]' $Coordinates.Count
    for($i=0;$i -lt $Coordinates.Count;$i++) { $points[$i]=New-Object Drawing.PointF ([float]$Coordinates[$i][0]),([float]$Coordinates[$i][1]) }
    $pen=New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($Color)),$Width
    $pen.LineJoin=[Drawing.Drawing2D.LineJoin]::Round
    if($Dashed){$pen.DashStyle=[Drawing.Drawing2D.DashStyle]::Dash}
    $g.DrawLines($pen,$points)
    $last=$points[-1];$prev=$points[-2];$dx=$last.X-$prev.X;$dy=$last.Y-$prev.Y
    $length=[Math]::Sqrt($dx*$dx+$dy*$dy);$ux=$dx/$length;$uy=$dy/$length
    $triangle=New-Object 'Drawing.PointF[]' 3
    $triangle[0]=$last
    $triangle[1]=New-Object Drawing.PointF ([float]($last.X-19*$ux+9*$uy)),([float]($last.Y-19*$uy-9*$ux))
    $triangle[2]=New-Object Drawing.PointF ([float]($last.X-19*$ux-9*$uy)),([float]($last.Y-19*$uy+9*$ux))
    $brush=New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($Color))
    $g.FillPolygon($brush,$triangle);$brush.Dispose();$pen.Dispose()
}

Text-At 'RESILIENCELAB' 110 48 2300 100 76 '#153D35' $true
Text-At 'Arquitectura completa · matrícula universitaria distribuida' 115 150 3600 65 37
Panel 80 250 3840 2410 '#FFFFFF' '#B5C5CD' 3
Text-At 'TU COMPUTADORA  /  Windows 11 + Docker Desktop sobre WSL2' 125 270 3650 55 32 '#526873' $true

Card 250 350 650 190 'NAVEGADOR / USUARIO' "Matrícula · Cursos y cupos · Estado`nAplicación: http://localhost:8080`nMonitoreo: localhost:3000 / :9090" $green '#F0F8F4'
Card 3000 350 750 190 'POWERSHELL + DOCKER COMPOSE' "Inicia, detiene y configura 1, 2 o 3 réplicas.`nOrquesta pruebas, caída y recuperación.`nArchivos locales: compose.yaml y scripts/" $orange '#FFF8EB'

Panel 140 640 3720 1560 '#F8FAFC' '#C3D2D9' 2
Text-At 'RED DOCKER: resiliencelab_lab  ·  comunicación interna por nombre de servicio' 180 655 3000 50 29 '#526873' $true

# Flujos principales, dibujados antes de las tarjetas.
Arrow @(@(575,540),@(575,590),@(1500,590),@(1500,730)) $green
Text-At 'HTTP: localhost:8080 → Traefik :80' 780 545 830 38 25 $green
Arrow @(@(1150,840),@(900,840)) $green
Text-At '/ → HTML, CSS y JS' 910 755 230 75 23 $green
Arrow @(@(1850,810),@(1940,810),@(1940,760),@(2050,760)) $green
Arrow @(@(1850,840),@(1915,840),@(1915,1110),@(2050,1110)) $green
Arrow @(@(1850,870),@(1890,870),@(1890,1460),@(2050,1460)) $gray $true
Text-At '/api' 1950 703 95 38 23 $green
Text-At '/api' 1950 1054 95 38 23 $green
Text-At 'opcional' 1920 1403 130 38 22 $gray

# SQL de las tres réplicas hacia el mismo PostgreSQL.
Arrow @(@(2750,760),@(2940,760),@(2940,1080),@(3000,1080)) $blue
Arrow @(@(2750,1110),@(3000,1110)) $blue
Arrow @(@(2750,1460),@(2940,1460),@(2940,1140),@(3000,1140)) $gray $true
Text-At 'SQL' 2915 955 90 40 23 $blue
Arrow @(@(3375,870),@(3375,1000)) $orange $true
Text-At 'DDL / permisos' 3410 902 300 45 24 $orange

# Monitoreo: el origen es Prometheus; las puntas señalan /metrics.
Arrow @(@(1500,1920),@(1500,1830),@(2820,1830),@(2820,790),@(2750,790)) $purple $true 3
Arrow @(@(2820,1140),@(2750,1140)) $purple $true 3
Arrow @(@(2820,1490),@(2750,1490)) $gray $true 3
Text-At 'Prometheus consulta /metrics cada 5 s en las réplicas activas' 1530 1784 1250 42 24 $purple
Arrow @(@(2050,2030),@(1850,2030)) $purple
Text-At 'PromQL' 1870 1974 160 40 23 $purple

# Las pruebas pasan por el mismo proxy; lab-tools también usa SQL.
Arrow @(@(900,1460),@(1020,1460),@(1020,910),@(1150,910)) $orange $true 3
Arrow @(@(900,1760),@(1020,1760),@(1020,1460)) $orange $true 3
Text-At 'Tráfico de prueba`npor Traefik'.Replace('`n',"`n") 755 1190 350 85 24 $orange
Arrow @(@(900,1800),@(1090,1800),@(1090,1730),@(3375,1730),@(3375,1290)) $orange $true 3
Text-At 'SQL administrativo: fixtures, verificación y resultados' 1250 1682 1350 42 23 $orange

Card 250 730 650 220 'FRONTEND · Nginx :80' "Entrega los archivos de la página.`nInterfaz responsive sin framework.`nEl JavaScript del navegador llama /api.`nNo escribe directamente en PostgreSQL." $green
Card 1150 730 700 220 'TRAEFIK · entrada y balanceo' "Host :8080 → puerto interno :80`n/ → frontend · /api → backends`nDistribuye las solicitudes entre réplicas.`nConsulta /ready cada 2 s; timeout 1 s." $green '#F0F8F4'
Card 2050 650 700 220 'BACKEND-1 · Express :3000' "Réplica habitual con su propio pool.`nCursos, matrículas e idempotencia.`n/live · /ready · /metrics`nIdentifica la instancia en cada respuesta." $green
Card 2050 1000 700 220 'BACKEND-2 · Express :3000' "Segunda copia del mismo programa.`nProceso y métricas independientes.`nComparte el estado mediante PostgreSQL.`nPuede continuar si otra réplica falla." $green
Card 2050 1350 700 220 'BACKEND-3 · Express :3000' "OPCIONAL: escenario de tres réplicas.`nSe activa y enruta mediante scripts.`nTambién se incorpora a Prometheus.`nHabitualmente permanece detenido." $gray '#F2F4F6' $true
Card 3000 650 750 220 'MIGRATE · trabajo de inicio' "Aplica las migraciones pendientes.`nPrepara tablas, cursos y restricciones.`nConfigura el rol restringido de la API.`nFinaliza correctamente: Exited (0)." $orange '#FFF8EB'
Card 3000 1000 750 290 'POSTGRESQL · :5432 interno' "courses · enrollments · idempotency_requests`nlab_runs · lab_events · schema_migrations`nTransacciones y bloqueo de filas.`nReserva atómica de cupos + restricción UNIQUE.`nLa API no puede modificar cupos directamente.`nBase de datos única; sin puerto publicado." $blue '#EDF4FD'
Card 250 1350 650 220 'K6 · contenedor temporal' "Perfil test: simula clientes concurrentes.`nCarga equivalente con 1 y 3 réplicas.`nTráfico durante caída y degradación.`nGuarda resúmenes reales de cada ejecución." $orange '#FFF8EB'
Card 250 1650 650 220 'TESTS / LAB-TOOLS · temporal' "Comprueba API, SQL y monitoreo.`nConcurrencia, duplicados e idempotencia.`nGuarda resultados y eventos en PostgreSQL.`nAnota eventos mediante la API de Grafana." $orange '#FFF8EB'
Card 1150 1920 700 220 'PROMETHEUS · :9090' "Acceso local: http://localhost:9090`nRecoge métricas cada 5 segundos.`nTargets según las réplicas configuradas.`nSolicitudes, duración, errores y salud." $purple '#F5F0FA'
Card 2050 1920 700 220 'GRAFANA · :3000' "Acceso local: http://localhost:3000`n17 paneles aprovisionados automáticamente.`nRPS, media/p95, errores, CPU y memoria.`nComparaciones k6 y anotaciones de eventos." $purple '#F5F0FA'

# Volúmenes y evidencia quedan fuera de la vida de un contenedor.
Arrow @(@(1500,2140),@(1500,2360)) $purple
Arrow @(@(2400,2140),@(2400,2360)) $purple
Arrow @(@(3650,1290),@(3650,2360)) $blue
Arrow @(@(575,1870),@(575,2360)) $orange $true 3
Arrow @(@(250,1460),@(185,1460),@(185,2310),@(400,2310),@(400,2360)) $orange $true 3
Card 250 2360 650 240 'ARTIFACTS / · carpeta local' "JSON de k6 y pruebas.`nCSV de CPU/memoria y resultados.`nEvidencia de concurrencia y recuperación.`nPowerShell exporta y mide recursos Docker." $orange '#FFF8EB'
Card 1150 2360 700 240 'VOLUMEN · Prometheus' "resiliencelab_prometheus_data`nConserva series temporales.`nRetención: 3 días o 256 MB de bloques.`nLos archivos de trabajo ocupan espacio extra." $purple '#F5F0FA'
Card 2050 2360 700 240 'VOLUMEN · Grafana' "resiliencelab_grafana_data`nConserva usuarios, ajustes y anotaciones.`nDatasource y dashboard desde monitoring/.`nEl archivo del dashboard se sondea cada 30 s." $purple '#F5F0FA'
Card 3000 2360 750 240 'VOLUMEN · PostgreSQL' "resiliencelab_postgres_data`nConserva cursos, matrículas e idempotencia.`nTambién resultados y eventos del laboratorio.`nDetener contenedores no borra estos datos." $blue '#EDF4FD'

Text-At 'RECORRIDO DE UNA MATRÍCULA' 110 2710 3500 58 35 '#153D35' $true
$steps=@(
    @('1 · NAVEGADOR','Envía estudiante y curso, con clave de idempotencia.'),
    @('2 · TRAEFIK','Elige una réplica disponible para atender la solicitud.'),
    @('3 · BACKEND','Valida los datos e inicia una transacción en PostgreSQL.'),
    @('4 · POSTGRESQL','Bloquea el curso, reserva el cupo y evita duplicados.'),
    @('5 · RESPUESTA','Confirma la matrícula o explica el rechazo sin sobrecupos.')
)
for($i=0;$i -lt $steps.Count;$i++) {
    $x=110+($i*770)
    Card $x 2790 700 160 $steps[$i][0] $steps[$i][1] $green '#FFFFFF'
    if($i -lt 4) { Arrow @(@(($x+705),2870),@(($x+760),2870)) $green }
}
Text-At 'LEYENDA' 110 3010 200 42 27 '#526873' $true
Text-At 'VERDE: aplicación / HTTP' 330 3010 650 42 26 $green
Text-At 'AZUL: datos / SQL' 1020 3010 550 42 26 $blue
Text-At 'MORADO: métricas / monitoreo' 1620 3010 850 42 26 $purple
Text-At 'OCRE: pruebas / preparación' 2510 3010 760 42 26 $orange
Text-At 'GRIS: opcional' 3330 3010 500 42 26 $gray
Text-At 'Estado normal: 7 servicios activos + migrate terminado. Tercera réplica opcional; k6 y tests son temporales.' 110 3080 3780 46 30 '#153D35' $true
Text-At 'Todos los puertos publicados escuchan solo en 127.0.0.1. Las flechas indican solicitudes o escrituras; las respuestas se omiten para facilitar la lectura.' 110 3140 3780 48 26
Text-At 'Límites: una sola computadora y un solo PostgreSQL. Replicar el backend no proporciona recuperación ante la pérdida del equipo o de la base de datos.' 110 3190 3780 48 26
Text-At 'Fuente: compose.yaml + configuración real de Traefik, Prometheus, Grafana y scripts. Vista lógica; las líneas no representan redes físicas separadas.' 110 3240 3780 48 24 '#526873'

$bitmap.Save($outputPath,[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$bitmap.Dispose()
Write-Output $outputPath

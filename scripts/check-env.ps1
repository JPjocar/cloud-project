param([switch]$RequireDocker)
$ErrorActionPreference = 'Continue'
Write-Host '=== Entorno visible desde esta sesion ==='
Write-Host "Sistema: $([Environment]::OSVersion.VersionString)"
Write-Host "PowerShell: $($PSVersionTable.PSVersion)"
Write-Host "Carpeta del proyecto: $(Split-Path -Parent $PSScriptRoot)"
if ($env:SSH_CONNECTION -or $PSSenderInfo) { Write-Warning 'Sesion remota: los datos pertenecen al equipo de ejecucion.' }
else { Write-Host 'Sesion Windows sin indicadores de SSH/PowerShell remoto; comprueba que la ruta corresponde a tu PC.' }
$checks = @(
    @{ Name = 'Node.js'; Command = 'node'; Args = @('--version') },
    @{ Name = 'npm'; Command = 'npm.cmd'; Args = @('--version') },
    @{ Name = 'Python (opcional)'; Command = 'python'; Args = @('--version') },
    @{ Name = 'Git'; Command = 'git'; Args = @('--version') },
    @{ Name = 'Docker Compose'; Command = 'docker'; Args = @('compose', 'version') }
)
foreach ($check in $checks) {
    Write-Host "--- $($check.Name)"
    if (Get-Command $check.Command -ErrorAction SilentlyContinue) { & $check.Command @($check.Args) }
    else { Write-Warning "$($check.Name) no esta en PATH. No se instalara automaticamente." }
}
$dockerReady = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
    & docker version
    & docker info
    $dockerReady = $LASTEXITCODE -eq 0
    if (-not $dockerReady) { Write-Warning 'No se pudo acceder al motor. Abre Docker Desktop, espera a Engine running y usa contenedores Linux. Una sesion restringida puede bloquear el acceso.' }
}
if (Get-Command wsl -ErrorAction SilentlyContinue) { & wsl --status; & wsl --list --verbose }
try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    Write-Host ('RAM total: {0:N2} GiB; disponible: {1:N2} GiB' -f ($os.TotalVisibleMemorySize / 1MB), ($os.FreePhysicalMemory / 1MB))
    if ($os.FreePhysicalMemory -lt 2MB) { Write-Warning 'Hay menos de 2 GiB de RAM libre. Cierra aplicaciones si Docker responde lento.' }
} catch { Write-Warning "No se pudo consultar RAM: $($_.Exception.Message)" }
try {
    $disk = Get-PSDrive -Name ([IO.Path]::GetPathRoot($PSScriptRoot).TrimEnd('\').TrimEnd(':')) -ErrorAction Stop
    if ($null -eq $disk.Free) { throw 'La sesion no informa espacio disponible.' }
    Write-Host ('Disco: {0:N2} GiB libres' -f ($disk.Free / 1GB))
    if ($disk.Free -lt 5GB) { Write-Warning 'Se recomiendan al menos 5 GiB libres para imagenes y cache.' }
} catch { Write-Warning "No se pudo consultar disco: $($_.Exception.Message)" }
try {
    $settingsFile = Join-Path $PSScriptRoot 'common.ps1'
    . $settingsFile
    $settings = Get-LabSettings
    $ports = @([int]$settings.APP_PORT, [int]$settings.GRAFANA_PORT, [int]$settings.PROMETHEUS_PORT)
    $connections = Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in $ports }
    if ($connections) { Write-Warning 'Puertos ocupados (pueden pertenecer a este proyecto si ya esta iniciado):'; $connections | Format-Table LocalAddress,LocalPort,OwningProcess }
    else { Write-Host "Puertos disponibles: $($ports -join ', ')" }
} catch { Write-Warning "No se pudieron consultar puertos: $($_.Exception.Message)" }
Write-Host 'Este script solo diagnostica; no instala ni cambia configuraciones.'
if ($RequireDocker -and -not $dockerReady) { throw 'Docker Engine no esta accesible.' }

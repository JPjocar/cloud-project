$ErrorActionPreference = 'Stop'
$script:ProjectRoot = Split-Path -Parent $PSScriptRoot

function Invoke-LabCompose {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$DockerArgs)
    & docker compose --project-directory $script:ProjectRoot --file (Join-Path $script:ProjectRoot 'compose.yaml') @DockerArgs
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose fallo (codigo $LASTEXITCODE). Revisa Docker Desktop y los logs." }
}

function Get-LabSettings {
    $settings = @{ APP_PORT = '8080'; GRAFANA_PORT = '3000'; PROMETHEUS_PORT = '9090' }
    $envFile = Join-Path $script:ProjectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in Get-Content -LiteralPath $envFile) {
            if ($line -match '^([A-Z_0-9]+)=(.*)$') { $settings[$matches[1]] = $matches[2].Trim() }
        }
    }
    foreach ($key in @($settings.Keys)) {
        $override = [Environment]::GetEnvironmentVariable($key)
        if ($null -ne $override) { $settings[$key] = $override }
    }
    return $settings
}

function Write-LabUtf8 {
    param([string]$Path, [string]$Content)
    $temporaryPath = "$Path.tmp"
    [IO.File]::WriteAllText($temporaryPath, $Content, (New-Object Text.UTF8Encoding $false))
    Move-Item -LiteralPath $temporaryPath -Destination $Path -Force
}

function Set-LabRuntime {
    param([ValidateRange(1,3)][int]$Replicas)
    $settings = Get-LabSettings
    $servers = @(1..$Replicas | ForEach-Object { @{ url = "http://backend-$($_):3000" } })
    $routes = @{
        http = @{
            routers = @{
                api = @{ entryPoints = @('web'); rule = 'PathPrefix(`/api`)'; priority = 100; service = 'backend' }
                frontend = @{ entryPoints = @('web'); rule = 'PathPrefix(`/`)'; service = 'frontend' }
            }
            services = @{
                backend = @{ loadBalancer = @{ healthCheck = @{ path = '/ready'; interval = '2s'; timeout = '1s' }; servers = $servers } }
                frontend = @{ loadBalancer = @{ servers = @(@{ url = 'http://frontend:80' }) } }
            }
        }
    }
    Write-LabUtf8 (Join-Path $script:ProjectRoot 'docker/traefik/dynamic.yml') ($routes | ConvertTo-Json -Depth 12)
    $targets = @(1..$Replicas | ForEach-Object { @{ targets = @("backend-$($_):3000"); labels = @{ replica = "backend-$_" } } })
    Write-LabUtf8 (Join-Path $script:ProjectRoot 'monitoring/prometheus/targets/backends.json') (ConvertTo-Json -InputObject $targets -Depth 6)
    $runtime = @{ replicas = $Replicas; monitoring = @{ grafana = "http://localhost:$($settings.GRAFANA_PORT)/d/resiliencelab-mvp"; prometheus = "http://localhost:$($settings.PROMETHEUS_PORT)" } }
    Write-LabUtf8 (Join-Path $script:ProjectRoot 'docker/runtime/config.json') ($runtime | ConvertTo-Json -Depth 5)
}

function Get-LabReplicaCount {
    return [int]((Get-Content -Raw -LiteralPath (Join-Path $script:ProjectRoot 'docker/runtime/config.json')) | ConvertFrom-Json).replicas
}

function Add-LabEvent {
    param([string]$Kind, [string]$Message)
    Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js event $Kind $Message
}

function Wait-LabLoad {
    param([string]$ContainerName, [string]$OutputName)
    if ($ContainerName -notmatch '^resiliencelab-k6-[a-zA-Z0-9_-]+$') { throw 'Contenedor de prueba invalido.' }
    $containerIds = @(& docker compose --project-directory $script:ProjectRoot --file (Join-Path $script:ProjectRoot 'compose.yaml') ps --quiet)
    $samples = @()
    do {
        $running = & docker inspect --format '{{.State.Running}}' $ContainerName
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo consultar el contenedor k6.' }
        if ($running -ne 'true') { break }
        $timestamp = [DateTime]::UtcNow.ToString('o')
        $statistics = & docker stats --no-stream --format '{{json .}}' @containerIds
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron medir recursos Docker.' }
        foreach ($line in $statistics) {
            $stat = $line | ConvertFrom-Json
            $samples += [PSCustomObject]@{ timestamp = $timestamp; container = $stat.Name; cpu_percent = $stat.CPUPerc; memory_usage = $stat.MemUsage; memory_percent = $stat.MemPerc; pids = $stat.PIDs }
        }
        Start-Sleep -Seconds 2
    } while ($true)
    $samples | Export-Csv -LiteralPath (Join-Path $script:ProjectRoot "artifacts/$OutputName-resources.csv") -NoTypeInformation -Encoding UTF8
    $loadExit = & docker wait $ContainerName
    if ($LASTEXITCODE -ne 0 -or [int]$loadExit -ne 0) { throw "k6 fallo: $loadExit. El resultado permanece en artifacts si se pudo generar." }
}

function Show-LabUrls {
    $settings = Get-LabSettings
    Write-Host "Aplicacion: http://localhost:$($settings.APP_PORT)"
    Write-Host "Grafana:    http://localhost:$($settings.GRAFANA_PORT)/d/resiliencelab-mvp"
    Write-Host "Prometheus: http://localhost:$($settings.PROMETHEUS_PORT)"
    Write-Host 'Las credenciales locales de Grafana estan en .env (GRAFANA_ADMIN_USER y GRAFANA_ADMIN_PASSWORD).'
}

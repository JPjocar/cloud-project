param([ValidateRange(1,3)][int]$Replicas = 2, [switch]$NoBuild)
. (Join-Path $PSScriptRoot 'common.ps1')
$envFile = Join-Path $script:ProjectRoot '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = New-Object byte[] 24
        $rng.GetBytes($bytes)
        $dbPassword = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        $rng.GetBytes($bytes)
        $grafanaPassword = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
    } finally { $rng.Dispose() }
    $content = Get-Content -Raw -LiteralPath (Join-Path $script:ProjectRoot '.env.example')
    $content = $content.Replace('POSTGRES_PASSWORD=demo_local_cambiar', "POSTGRES_PASSWORD=$dbPassword").Replace('GRAFANA_ADMIN_PASSWORD=demo_local_cambiar', "GRAFANA_ADMIN_PASSWORD=$grafanaPassword")
    [IO.File]::WriteAllText($envFile, $content, (New-Object Text.UTF8Encoding $false))
    Write-Host 'Creado .env con credenciales aleatorias para este laboratorio local.'
}
$existingEnv = Get-Content -Raw -LiteralPath $envFile
foreach ($newKey in @('API_DB_PASSWORD', 'LAB_TOKEN')) {
    if ($existingEnv -notmatch "(?m)^$newKey=" -or $existingEnv -match "(?m)^$newKey=demo_local_cambiar") {
        $newBytes = New-Object byte[] 24
        $newRng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $newRng.GetBytes($newBytes) } finally { $newRng.Dispose() }
        $newValue = [BitConverter]::ToString($newBytes).Replace('-', '').ToLowerInvariant()
        if ($existingEnv -match "(?m)^$newKey=") { $existingEnv = [regex]::Replace($existingEnv, "(?m)^$newKey=.*$", "$newKey=$newValue") }
        else { $existingEnv += "`r`n$newKey=$newValue`r`n" }
    }
}
[IO.File]::WriteAllText($envFile, $existingEnv, (New-Object Text.UTF8Encoding $false))
& docker info --format '{{.OSType}}'
if ($LASTEXITCODE -ne 0) { throw 'Abre Docker Desktop y espera a que el motor este disponible.' }
Write-Host "Iniciando ResilienceLab con $Replicas instancia(s), sin borrar datos..."
Set-LabRuntime -Replicas $Replicas
Invoke-LabCompose config --quiet
if (-not $NoBuild) { Invoke-LabCompose build migrate frontend }
$startServices = @('postgres','migrate','frontend','prometheus','grafana','traefik') + @(1..$Replicas | ForEach-Object { "backend-$_" })
Invoke-LabCompose --profile extra up --detach --wait --wait-timeout 180 @startServices
Invoke-LabCompose restart traefik
foreach ($index in 1..3) {
    if ($index -gt $Replicas) { Invoke-LabCompose --profile extra stop "backend-$index" }
}
Write-Host 'ResilienceLab iniciado.'
Show-LabUrls

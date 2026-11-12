. (Join-Path $PSScriptRoot 'common.ps1')
if ((Get-LabReplicaCount) -ne 2) { throw 'Restaura dos replicas antes de comprobar el inicio desde cero.' }
$freshProject = "resiliencelab-freshcheck-$(Get-Date -Format 'yyyyMMddHHmmss')"
$overrideFile = Join-Path $script:ProjectRoot 'artifacts/freshcheck.env'
Write-LabUtf8 $overrideFile "APP_PORT=18080`nGRAFANA_PORT=13000`nPROMETHEUS_PORT=19090`n"
$composeArgs = @('compose','--project-directory',$script:ProjectRoot,'--file',(Join-Path $script:ProjectRoot 'compose.yaml'),'--project-name',$freshProject,'--env-file',(Join-Path $script:ProjectRoot '.env'),'--env-file',$overrideFile,'--profile','extra')
$passed = $false
try {
    Write-Host "Inicio aislado desde volumenes nuevos: $freshProject. El proyecto principal sigue activo."
    & docker @composeArgs up --detach --wait --wait-timeout 180 postgres migrate frontend prometheus grafana backend-1 backend-2 traefik
    if ($LASTEXITCODE -ne 0) { throw 'Fallo el inicio aislado.' }
    $savedPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & docker @composeArgs --profile test run --rm --no-deps tests 2>&1 | ForEach-Object { $_.ToString() } | Tee-Object -FilePath (Join-Path $script:ProjectRoot 'artifacts/freshcheck-tests.txt')
        $testExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $savedPreference }
    if ($testExit -ne 0) { throw 'Fallaron las pruebas contra la instalacion nueva.' }
    $passed = $true
} finally {
    & docker @composeArgs down --remove-orphans
    $manifest = @{ project = $freshProject; passed = $passed; checkedAt = [DateTime]::UtcNow.ToString('o'); volumes = @("$($freshProject)_postgres_data", "$($freshProject)_prometheus_data", "$($freshProject)_grafana_data"); note = 'Contenedores retirados. Volumenes conservados; no se borraron datos persistentes.' }
    Write-LabUtf8 (Join-Path $script:ProjectRoot 'artifacts/freshcheck.json') ($manifest | ConvertTo-Json -Depth 5)
}
Write-Host 'Inicio desde cero verificado. Los tres volumenes de comprobacion quedan identificados en artifacts/freshcheck.json para su limpieza posterior.'

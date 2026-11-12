. (Join-Path $PSScriptRoot 'common.ps1')
& (Join-Path $PSScriptRoot 'set-replicas.ps1') -Replicas 2
$name = "failure-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')"
$containerName = "resiliencelab-k6-$name"
try {
    Add-LabEvent 'failure_start' 'Inicia trafico continuo antes de detener backend-2'
    Invoke-LabCompose --profile test run --detach --no-deps --name $containerName k6 run --env REPLICAS=2 --env SCENARIO=failure --env DURATION=35s --env VUS=10 --env "OUTPUT_NAME=$name" /scripts/load.js
    Start-Sleep -Seconds 4
    Invoke-LabCompose stop --timeout 1 backend-2
    Add-LabEvent 'replica_down' 'backend-2 detenido intencionalmente; observar convergencia del health check'
    Start-Sleep -Seconds 5
    Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js observe backend-1 "$name-down" only
    Invoke-LabCompose start backend-2
    Start-Sleep -Seconds 6
    Add-LabEvent 'replica_recovered' 'backend-2 iniciado nuevamente'
    Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js observe backend-2 "$name-recovery"
    $exitCode = & docker wait $containerName
    if ($LASTEXITCODE -ne 0 -or [int]$exitCode -ne 0) { throw 'k6 no termino correctamente; revisa los logs del contenedor.' }
    Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js save-run $name
    Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js export
} finally {
    Invoke-LabCompose start backend-2
    & docker rm --force $containerName
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Revisa si quedo el contenedor temporal k6 del escenario.' }
}
Write-Host "Escenario guardado: artifacts/$name*.json. Estado normal: dos replicas."

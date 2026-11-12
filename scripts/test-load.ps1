param([ValidateRange(1,3)][int]$Replicas = 2, [ValidateRange(5,120)][int]$DurationSeconds = 20, [ValidateRange(1,100)][int]$Vus = 10, [ValidateSet('baseline','degradation-baseline','degradation')][string]$Scenario = 'baseline', [ValidateRange(0,1000)][int]$DelayMs = 0)
. (Join-Path $PSScriptRoot 'common.ps1')
New-Item -ItemType Directory -Force -Path (Join-Path $script:ProjectRoot 'artifacts') | Out-Null
& (Join-Path $PSScriptRoot 'set-replicas.ps1') -Replicas $Replicas
$name = "$Scenario-r$Replicas-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')"
Add-LabEvent 'load_start' "Inicio $Scenario, replicas=$Replicas, VUs=$Vus, duracion=$DurationSeconds s, retraso=$DelayMs ms"
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js warmup
$containerName = "resiliencelab-k6-$name"
try {
    Invoke-LabCompose --profile test run --detach --no-deps --name $containerName k6 run --env "REPLICAS=$Replicas" --env "SCENARIO=$Scenario" --env "VUS=$Vus" --env "DURATION=$($DurationSeconds)s" --env "DELAY_MS=$DelayMs" --env "OUTPUT_NAME=$name" /scripts/load.js
    Wait-LabLoad -ContainerName $containerName -OutputName $name
} finally { & docker rm --force $containerName }
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js save-run $name
Add-LabEvent 'load_end' "Finalizo $name"
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js export
Write-Host "Resultado: artifacts/$name.json"

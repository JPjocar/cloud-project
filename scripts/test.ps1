. (Join-Path $PSScriptRoot 'common.ps1')
Write-Host 'Pruebas reales a traves de Traefik y PostgreSQL. El sistema debe estar iniciado.'
Write-Host 'Se crean cursos temporales identificados por prueba y se retiran al finalizar; no se modifican matriculas del portal.'
$artifactDir = Join-Path $script:ProjectRoot 'artifacts'
New-Item -ItemType Directory -Force -Path $artifactDir | Out-Null
$resultPath = Join-Path $artifactDir 'tests-latest.txt'
$env:EXPECTED_REPLICAS = [string](Get-LabReplicaCount)
$savedPreference = $ErrorActionPreference
try {
    # Windows PowerShell 5.1 trata stderr nativo como ErrorRecord al redirigir.
    # Compose escribe su progreso en stderr incluso cuando termina correctamente.
    $ErrorActionPreference = 'Continue'
    & docker compose --project-directory $script:ProjectRoot --file (Join-Path $script:ProjectRoot 'compose.yaml') --profile test run --rm --no-deps tests 2>&1 | ForEach-Object { $_.ToString() } | Tee-Object -FilePath $resultPath
    $testExit = $LASTEXITCODE
} finally { $ErrorActionPreference = $savedPreference }
Remove-Item Env:EXPECTED_REPLICAS -ErrorAction SilentlyContinue
Write-Host "Resultado guardado en $resultPath"
if ($testExit -ne 0) { throw "Las pruebas fallaron (codigo $testExit). Revisa el resultado." }
Write-Host 'Todas las pruebas finalizaron correctamente.'

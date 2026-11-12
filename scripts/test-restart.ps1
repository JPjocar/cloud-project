. (Join-Path $PSScriptRoot 'common.ps1')
if ((Get-LabReplicaCount) -ne 2) { throw 'Usa restore.ps1 para dejar dos replicas antes de esta prueba.' }
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js prepare-persistence
Invoke-LabCompose restart backend-1 backend-2
Invoke-LabCompose --profile extra up --detach --wait --wait-timeout 120 backend-1 backend-2 traefik
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js verify-persistence

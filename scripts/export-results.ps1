. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-LabCompose --profile test run --rm --no-deps tests node /app/tests/lab-tools.js export

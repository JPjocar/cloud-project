. (Join-Path $PSScriptRoot 'common.ps1')
Write-Host 'Deteniendo solo ResilienceLab. Los datos persistentes se conservan.'
Invoke-LabCompose --profile extra down --remove-orphans

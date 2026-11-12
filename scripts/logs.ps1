param([string]$Service = '', [switch]$Follow)
. (Join-Path $PSScriptRoot 'common.ps1')
$dockerArgs = @('logs', '--tail', '100')
if ($Follow) { $dockerArgs += '--follow' }
if ($Service) { $dockerArgs += $Service }
Invoke-LabCompose @dockerArgs

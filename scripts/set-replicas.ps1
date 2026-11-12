param([Parameter(Mandatory=$true)][ValidateRange(1,3)][int]$Replicas)
. (Join-Path $PSScriptRoot 'common.ps1')
& (Join-Path $PSScriptRoot 'start.ps1') -Replicas $Replicas -NoBuild
Add-LabEvent 'scale' "Configuradas $Replicas replicas por PowerShell"

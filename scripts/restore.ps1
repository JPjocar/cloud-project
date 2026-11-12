param([ValidateRange(1,3)][int]$Replicas = 2)
. (Join-Path $PSScriptRoot 'common.ps1')
& (Join-Path $PSScriptRoot 'start.ps1') -Replicas $Replicas -NoBuild
Add-LabEvent 'restore' "Estado normal restaurado con $Replicas replicas"

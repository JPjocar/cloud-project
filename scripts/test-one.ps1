param([ValidateRange(5,120)][int]$DurationSeconds = 20, [ValidateRange(1,100)][int]$Vus = 10)
& (Join-Path $PSScriptRoot 'test-load.ps1') -Replicas 1 -DurationSeconds $DurationSeconds -Vus $Vus

param([ValidateRange(5,120)][int]$DurationSeconds = 20, [ValidateRange(1,100)][int]$Vus = 10, [ValidateRange(1,1000)][int]$DelayMs = 250)
& (Join-Path $PSScriptRoot 'test-load.ps1') -Replicas 2 -DurationSeconds $DurationSeconds -Vus $Vus -Scenario degradation-baseline -DelayMs 0
& (Join-Path $PSScriptRoot 'test-load.ps1') -Replicas 2 -DurationSeconds $DurationSeconds -Vus $Vus -Scenario degradation -DelayMs $DelayMs

param([ValidateRange(1,5)][int]$Rounds = 2, [ValidateRange(5,120)][int]$DurationSeconds = 20, [ValidateRange(1,100)][int]$Vus = 10)
. (Join-Path $PSScriptRoot 'common.ps1')
try {
    & (Join-Path $PSScriptRoot 'compare.ps1') -Rounds $Rounds -DurationSeconds $DurationSeconds -Vus $Vus
    & (Join-Path $PSScriptRoot 'test-concurrency.ps1')
    & (Join-Path $PSScriptRoot 'test-failure.ps1')
    & (Join-Path $PSScriptRoot 'test-degradation.ps1') -DurationSeconds $DurationSeconds -Vus $Vus
    & (Join-Path $PSScriptRoot 'export-results.ps1')
} finally { & (Join-Path $PSScriptRoot 'restore.ps1') -Replicas 2 }

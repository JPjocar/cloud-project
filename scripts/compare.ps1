param([ValidateRange(1,5)][int]$Rounds = 2, [ValidateRange(5,120)][int]$DurationSeconds = 20, [ValidateRange(1,100)][int]$Vus = 10)
. (Join-Path $PSScriptRoot 'common.ps1')
try {
    for ($round = 1; $round -le $Rounds; $round++) {
        $order = if ($round % 2 -eq 1) { @(1,3) } else { @(3,1) }
        foreach ($replicaCount in $order) {
            Write-Host "Ronda $round/${Rounds}: $replicaCount replica(s), $Vus VUs, $DurationSeconds segundos."
            & (Join-Path $PSScriptRoot 'test-load.ps1') -Replicas $replicaCount -DurationSeconds $DurationSeconds -Vus $Vus
        }
    }
} finally { & (Join-Path $PSScriptRoot 'restore.ps1') -Replicas 2 }

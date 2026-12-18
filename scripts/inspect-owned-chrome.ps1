param(
    [Parameter(Mandatory=$true)][int]$RootProcessId,
    [Parameter(Mandatory=$true)][string]$ExpectedExecutable,
    [Parameter(Mandatory=$true)][string]$ExpectedProfile,
    [Parameter(Mandatory=$true)][int]$DebugPort,
    [string]$ExpectedStartTime = ''
)
$ErrorActionPreference = 'Stop'
$rootProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$RootProcessId"
if (-not $rootProcess) { throw 'Owned Chrome process exited' }
$expectedExe = (Resolve-Path -LiteralPath $ExpectedExecutable).Path
if (-not [string]::Equals($rootProcess.ExecutablePath,$expectedExe,[StringComparison]::OrdinalIgnoreCase)) { throw 'Chrome executable ownership changed' }
if (-not $rootProcess.CommandLine.Contains($ExpectedProfile)) { throw 'Chrome profile ownership mismatch' }
$started = (Get-Process -Id $RootProcessId).StartTime.ToUniversalTime().ToString('o')
if ($ExpectedStartTime -and $started -ne $ExpectedStartTime) { throw 'Chrome PID was reused' }
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort $DebugPort | Where-Object LocalAddress -In @('127.0.0.1','::1'))
if ($listeners.Count -eq 0 -or @($listeners | Where-Object OwningProcess -NE $RootProcessId).Count -gt 0) { throw 'Chrome debug listener ownership mismatch' }
$processes = @(Get-CimInstance Win32_Process)
$owned = [System.Collections.Generic.HashSet[int]]::new()
[void]$owned.Add($RootProcessId)
do {
    $added = $false
    foreach ($candidate in $processes) {
        if ($candidate.CreationDate -ge $rootProcess.CreationDate -and $owned.Contains([int]$candidate.ParentProcessId) -and $owned.Add([int]$candidate.ProcessId)) { $added = $true }
    }
} while ($added)
$members = @($processes | Where-Object { $owned.Contains([int]$_.ProcessId) -and [string]::Equals($_.ExecutablePath,$expectedExe,[StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { [int]$_.ProcessId })
[pscustomobject]@{startTime=$started; members=$members; debugListenerOwned=$true} | ConvertTo-Json -Compress

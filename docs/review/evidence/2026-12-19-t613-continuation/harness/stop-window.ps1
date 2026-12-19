param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference='Stop'
$casePath=[IO.Path]::GetFullPath($Out)
if(-not $casePath.StartsWith('C:\workspace\archscope\.tmp\t613-windows-20261219\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected owned fixture path'}
$owner=Get-Content (Join-Path $casePath '.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
$sample=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
$sample | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $casePath '.private-before-stop.json') -Encoding utf8
Set-Content (Join-Path $casePath '.private-done') done
Write-Output 'Owned root identity verified; signalled its fixture runner to stop.'

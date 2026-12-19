param([Parameter(Mandatory)][string]$Case)
$ErrorActionPreference='Stop'
if($Case -notmatch '^[a-z0-9-]+$'){throw 'Unexpected case name'}
$casePath=[IO.Path]::GetFullPath((Join-Path 'C:/workspace/archscope/.tmp/t613-builder-drag-20261219' $Case))
if(-not $casePath.StartsWith('C:\workspace\archscope\.tmp\t613-builder-drag-20261219\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected owned fixture path'}
$owner=Get-Content (Join-Path $casePath '.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
$sample=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
$sample | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $casePath '.private-before-stop.json') -Encoding utf8
Set-Content (Join-Path $casePath '.private-done') done
Write-Output "Owned root identity verified; signalled case $Case to stop."

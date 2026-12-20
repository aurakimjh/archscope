param([Parameter(Mandatory)][string]$Profile,[Parameter(Mandatory)][string]$Run,[switch]$Stop)
$ErrorActionPreference='Stop'
if($Profile -notmatch '^[a-z0-9-]+$' -or $Run -notmatch '^[a-z0-9-]+$'){throw 'Unexpected case name'}
$casePath=[IO.Path]::GetFullPath((Join-Path 'C:/workspace/archscope/.tmp/t613-pointer-route-20261220' "$Profile/$Run"))
if(-not $casePath.StartsWith('C:\workspace\archscope\.tmp\t613-pointer-route-20261220\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected owned path'}
$owner=Get-Content (Join-Path $casePath '.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
$sample=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
$sample | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $casePath '.private-before-stop.json') -Encoding utf8
if($Stop){Set-Content (Join-Path $casePath '.private-done') done}
Write-Output 'Exact owned root and descendants recorded.'

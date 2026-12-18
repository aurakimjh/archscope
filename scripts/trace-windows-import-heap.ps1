# Bounded native heap trace for the exact renderer of an owned diagnostic app.
# Raw ETL/stacks stay private. Never enable registry heap flags or a kernel trace.
param(
    [Parameter(Mandatory)][string]$ImportDirectory,
    [Parameter(Mandatory)][string]$ExpectedExecutable,
    [Parameter(Mandatory)][string]$ExpectedBuildCommit,
    [Parameter(Mandatory)][string]$TraceDirectory
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$import=[IO.Path]::GetFullPath($ImportDirectory)
$exe=[IO.Path]::GetFullPath($ExpectedExecutable)
$out=[IO.Path]::GetFullPath($TraceDirectory)
if(Test-Path -LiteralPath $out){throw 'Use a new private trace directory.'}
New-Item -ItemType Directory -Path $out | Out-Null
$xperf='C:\Program Files (x86)\Windows Kits\10\Windows Performance Toolkit\xperf.exe'
if(-not (Test-Path -LiteralPath $xperf)){throw 'Installed Windows Performance Toolkit xperf is required.'}
$session='ArchScopeRendererHeap-'+[guid]::NewGuid().ToString('N')
$etl=Join-Path $out 'renderer.etl'
$deadline=(Get-Date).AddMinutes(30)
$attempted=$false; $active=$false; $rootIdentity=$null; $rendererIdentity=$null
$report=[ordered]@{
    schemaVersion=1;scope='Single descriptor-owned diagnostic renderer, Windows heap allocation/reallocation stacks only'
    nativeAcceptance=$false;registryChanged=$false;kernelTrace=$false;rawTracePublished=$false
    startAfterCycle=28;stopAfterCycle=35;maximumFileMiB=256;traceStarted=$false;traceStopped=$false
    expectedBuildCommit=$ExpectedBuildCommit
    scriptSha256=(Get-FileHash -LiteralPath $PSCommandPath -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Progress {
    try{return Get-Content -LiteralPath (Join-Path $import 'progress.json') -Raw | ConvertFrom-Json}
    catch{return $null}
}
function Check-Identity($Expected) {
    $process=Get-Process -Id $Expected.pid -ErrorAction Stop
    if($process.Path -cne $Expected.path -or $process.StartTime.ToUniversalTime().ToString('o') -cne $Expected.start){throw 'Owned trace process identity changed.'}
}
try {
    while((Get-Date) -lt $deadline) {
        $progress=Progress
        if($null -ne $progress -and $progress.cycles.Count -ge 28){break}
        if(Test-Path -LiteralPath (Join-Path $import 'result.json')){throw 'Diagnostic app finished before trace start.'}
        Start-Sleep -Seconds 2
    }
    if($null -eq $progress -or $progress.cycles.Count -lt 28){throw 'Bounded wait for post-warmup trace expired.'}
    $descriptor=Get-Content -LiteralPath (Join-Path $import '.private-controller.json') -Raw | ConvertFrom-Json
    $endpoint=[Uri]$descriptor.url
    if($descriptor.schemaVersion -ne 1 -or $descriptor.token -notmatch '^[a-f0-9]{64}$' -or
        $endpoint.Scheme -ne 'http' -or $endpoint.Host -ne '127.0.0.1' -or $endpoint.AbsolutePath -ne '/v1/control' -or
        $endpoint.UserInfo -or $endpoint.Query -or $endpoint.Fragment){throw 'Invalid owned controller descriptor.'}
    $caps=Invoke-RestMethod -Uri $endpoint -Method Post -ContentType 'application/json' -Headers @{Authorization=('Bearer '+$descriptor.token)} -Body (@{id='heap-owner';command='capabilities';params=@{}}|ConvertTo-Json) -TimeoutSec 10
    if(-not $caps.ok -or $caps.result.buildCommit -cne $ExpectedBuildCommit){throw 'Owned build commit mismatch.'}
    $owned=& (Join-Path $PSScriptRoot 'acceptance/layout/sample-owned-process-tree.ps1') -RootProcessId $descriptor.pid -ExpectedExecutable $exe | ConvertFrom-Json
    if(-not $owned.responding -or -not $owned.hasMainWindow){throw 'Owned native diagnostic window is unavailable.'}
    $renderers=@($owned.members|Where-Object role -EQ 'renderer')
    if($renderers.Count -ne 1){throw 'Exactly one owned renderer is required.'}
    $rendererId=[int]($renderers[0].identity.Split('/')[0])
    $entry=Get-CimInstance Win32_Process -Filter "ProcessId=$rendererId"
    if("$($entry.ProcessId)/$($entry.CreationDate.ToUniversalTime().ToString('o'))" -cne $renderers[0].identity){throw 'Renderer start identity changed.'}
    $rootProcess=Get-Process -Id $descriptor.pid -ErrorAction Stop
    $rendererProcess=Get-Process -Id $rendererId -ErrorAction Stop
    $rootIdentity=@{pid=$rootProcess.Id;path=$rootProcess.Path;start=$rootProcess.StartTime.ToUniversalTime().ToString('o')}
    $rendererIdentity=@{pid=$rendererProcess.Id;path=$rendererProcess.Path;start=$rendererProcess.StartTime.ToUniversalTime().ToString('o')}
    if([IO.Path]::GetFileName($rendererIdentity.path) -ine 'msedgewebview2.exe'){throw 'Owned renderer executable mismatch.'}
    $state=@{session=$session;etl=$etl;root=$rootIdentity;renderer=$rendererIdentity}
    $state|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $out '.private-state.json') -Encoding utf8
    $report.ownedRootAndRendererVerified=$true
    $report.rendererFileVersion=(Get-Item -LiteralPath $rendererIdentity.path).VersionInfo.FileVersion
    $report.startedAt=(Get-Date).ToUniversalTime().ToString('o')
    $attempted=$true
    $startOutput=& $xperf -start $session -heap -Pids $rendererId -stackwalk 'HeapAlloc+HeapRealloc' -f $etl -BufferSize 1024 -MinBuffers 16 -MaxBuffers 64 -FileMode Circular -MaxFile 256 2>&1
    $report.startExitCode=$LASTEXITCODE
    $startOutput|Set-Content -LiteralPath (Join-Path $out '.private-start.txt') -Encoding utf8
    if($report.startExitCode -ne 0){throw 'Scoped native heap trace start failed.'}
    $active=$true;$report.traceStarted=$true
    $report|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $out 'progress.json') -Encoding utf8
    Write-Output 'Started only the exact owned renderer heap trace after cycle28.'
    while((Get-Date) -lt $deadline) {
        Check-Identity $rootIdentity;Check-Identity $rendererIdentity
        $progress=Progress
        if($null -ne $progress -and $progress.cycles.Count -ge 35){break}
        Start-Sleep -Seconds 2
    }
    if($null -eq $progress -or $progress.cycles.Count -lt 35){throw 'Bounded wait for trace stop expired.'}
    $report.lastCompletedCycleAtStop=[int]$progress.cycles.Count
} catch {
    $report.failure='Scoped trace did not complete; local private details retained'
    $_|Out-String|Set-Content -LiteralPath (Join-Path $out '.private-failure.txt') -Encoding utf8
} finally {
    if($attempted) {
        if($session -notmatch '^ArchScopeRendererHeap-[a-f0-9]{32}$'){throw 'Refusing unrelated trace session name.'}
        $stopOutput=& $xperf -stop $session 2>&1
        $report.stopExitCode=$LASTEXITCODE
        $report.traceStopped=$report.stopExitCode -eq 0
        $stopOutput|Set-Content -LiteralPath (Join-Path $out '.private-stop.txt') -Encoding utf8
        $report.stoppedAt=(Get-Date).ToUniversalTime().ToString('o')
        if(Test-Path -LiteralPath $etl){$report.traceBytes=(Get-Item -LiteralPath $etl).Length;$report.traceSha256=(Get-FileHash -LiteralPath $etl -Algorithm SHA256).Hash.ToLowerInvariant()}
    }
    $report|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $out 'result.json') -Encoding utf8
    Write-Output ($report|ConvertTo-Json -Depth 8)
}
if(-not $report.traceStarted -or -not $report.traceStopped -or $report.Contains('failure')){exit 1}

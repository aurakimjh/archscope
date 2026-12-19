param([switch]$RetainManual)
$ErrorActionPreference='Stop'
$task='C:/workspace/archscope/.tmp/t613-builder-drag-20261219'
$out='C:/workspace/archscope/docs/review/evidence/2026-12-19-builder-drag'
$cases=@('trace-baseline','layout-baseline-native','layout-portal-native','production-amd64','production-386','metadata-amd64','metadata-386')
if(-not $RetainManual){$cases+=@('manual-portal')}
$checked=0;$remaining=0;$retained=0
foreach($case in $cases){
    $sample=Get-Content (Join-Path $task "$case/.private-before-stop.json") -Raw | ConvertFrom-Json -DateKind String
    foreach($member in $sample.members){
        $checked++
        $memberId=[int]($member.identity.Split('/')[0])
        $entry=Get-CimInstance Win32_Process -Filter "ProcessId=$memberId"
        if($entry -and "$($entry.ProcessId)/$($entry.CreationDate.ToUniversalTime().ToString('o'))" -eq $member.identity){$remaining++}
    }
}
if($RetainManual){
    $owner=Get-Content (Join-Path $task 'manual-portal/.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
    $sample=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
    $sample | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $task 'manual-portal/.private-retained.json') -Encoding utf8
    $retained=$sample.members.Count
}
$certs=@(Get-ChildItem Cert:/CurrentUser/Root | Where-Object Subject -Match ArchScope)
$receipt=[ordered]@{schemaVersion=1;observedAt=[DateTime]::UtcNow.ToString('o');method='Read-only exact owned PID/creation-time and real CurrentUser Root/trust/proxy-journal recheck';stoppedCases=$cases;stoppedCaseOwnedIdentitiesChecked=$checked;stoppedCaseOwnedProcessesRemaining=$remaining;manualComparisonWindowRetained=[bool]$RetainManual;retainedCaseOwnedIdentities=$retained;allArchScopeCurrentUserRootCount=$certs.Count;userTrustRecordAbsent= -not(Test-Path (Join-Path $env:APPDATA 'ArchScope/captures/ca-trust.json'));recoveryJournalAbsent= -not(Test-Path (Join-Path $env:LOCALAPPDATA 'ArchScope/captures/system-proxy.json'));rawProcessInventoryPublic=$false;captureCAProxyOrSecurityChanged=$false}
if($remaining -ne 0 -or $certs.Count -ne 0 -or -not $receipt.userTrustRecordAbsent -or -not $receipt.recoveryJournalAbsent){throw 'Cleanup state is incomplete'}
$receipt | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'final-cleanup.json') -Encoding utf8
$receipt | ConvertTo-Json -Compress

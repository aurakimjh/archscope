$ErrorActionPreference='Stop'
$task='C:/workspace/archscope/.tmp/t613-pointer-route-20261220'
$out='C:/workspace/archscope/docs/review/evidence/2026-12-20-builder-input-route'
$samples=@('C:/workspace/archscope/.tmp/t613-durable-drag-20261219/manual/run-01/.private-retained.json','C:/workspace/archscope/.tmp/t613-durable-drag-20261219/manual/run-02/.private-before-stop.json')
foreach($case in @('control/run-01','control/run-02','native-control/run-01','native-manual/run-01','final-control/run-01')){$samples+=Join-Path $task "$case/.private-before-stop.json"}
$checked=0;$remaining=0
foreach($path in $samples){
    $sample=Get-Content -LiteralPath $path -Raw | ConvertFrom-Json -DateKind String
    foreach($member in $sample.members){
        $checked++;$memberId=[int]($member.identity.Split('/')[0])
        $entry=Get-CimInstance Win32_Process -Filter "ProcessId=$memberId"
        if($entry -and "$($entry.ProcessId)/$($entry.CreationDate.ToUniversalTime().ToString('o'))" -eq $member.identity){$remaining++}
    }
}
$owner=Get-Content (Join-Path $task 'final-manual/run-01/.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
$retained=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
$retained | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $task 'final-manual/run-01/.private-retained.json') -Encoding utf8
$certs=@(Get-ChildItem Cert:/CurrentUser/Root | Where-Object Subject -Match ArchScope)
$receipt=[ordered]@{schemaVersion=1;observedAt=[DateTime]::UtcNow.ToString('o');method='Read-only exact recorded PID/creation identities and actual Root/trust/proxy recovery paths';completedKnownIdentitiesChecked=$checked;completedKnownIdentitiesRemaining=$remaining;inputRouteWindowRetained=$true;retainedKnownIdentities=$retained.members.Count;allArchScopeCurrentUserRootCount=$certs.Count;userTrustRecordAbsent= -not(Test-Path (Join-Path $env:APPDATA 'ArchScope/captures/ca-trust.json'));recoveryJournalAbsent= -not(Test-Path (Join-Path $env:LOCALAPPDATA 'ArchScope/captures/system-proxy.json'));captureCAProxyOrSecurityChanged=$false;rawProcessInventoryPublic=$false}
if($checked -ne 49 -or $remaining -ne 0 -or $certs.Count -ne 0 -or -not $receipt.userTrustRecordAbsent -or -not $receipt.recoveryJournalAbsent){throw 'Unexpected cleanup state'}
$receipt | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'cleanup.json') -Encoding utf8
$receipt | ConvertTo-Json -Compress

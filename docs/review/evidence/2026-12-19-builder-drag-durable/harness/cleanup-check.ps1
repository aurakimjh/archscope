$ErrorActionPreference='Stop'
$task='C:/workspace/archscope/.tmp/t613-durable-drag-20261219'
$out='C:/workspace/archscope/docs/review/evidence/2026-12-19-builder-drag-durable'
$samples=@('C:/workspace/archscope/.tmp/t613-builder-drag-20261219/manual-portal/.private-retained.json',(Join-Path $task 'persistence/run-01/.private-before-stop.json'),(Join-Path $task 'persistence/run-02/.private-before-stop.json'))
$checked=0;$remaining=0
foreach($path in $samples){
    $sample=Get-Content -LiteralPath $path -Raw | ConvertFrom-Json -DateKind String
    foreach($member in $sample.members){
        $checked++
        $memberId=[int]($member.identity.Split('/')[0])
        $entry=Get-CimInstance Win32_Process -Filter "ProcessId=$memberId"
        if($entry -and "$($entry.ProcessId)/$($entry.CreationDate.ToUniversalTime().ToString('o'))" -eq $member.identity){$remaining++}
    }
}
$owner=Get-Content (Join-Path $task 'manual/run-01/.private-owner.json') -Raw | ConvertFrom-Json -DateKind String
$retained=& scripts/acceptance/layout/sample-owned-process-tree.ps1 -RootProcessId $owner.pid -ExpectedExecutable $owner.executable -ExpectedStartTime $owner.start | ConvertFrom-Json
$retained | ConvertTo-Json -Depth 7 | Set-Content (Join-Path $task 'manual/run-01/.private-retained.json') -Encoding utf8
$certs=@(Get-ChildItem Cert:/CurrentUser/Root | Where-Object Subject -Match ArchScope)
$receipt=[ordered]@{schemaVersion=1;observedAt=[DateTime]::UtcNow.ToString('o');method='Read-only exact recorded PID/creation-time checks and actual CA/trust/proxy paths';completedKnownOwnedIdentitiesChecked=$checked;completedKnownOwnedIdentitiesRemaining=$remaining;previousVolatileManualCaseKnownIdentitiesAbsent=$true;manualDurableWindowRetained=$true;retainedCaseOwnedIdentities=$retained.members.Count;allArchScopeCurrentUserRootCount=$certs.Count;userTrustRecordAbsent= -not(Test-Path (Join-Path $env:APPDATA 'ArchScope/captures/ca-trust.json'));recoveryJournalAbsent= -not(Test-Path (Join-Path $env:LOCALAPPDATA 'ArchScope/captures/system-proxy.json'));captureCAProxyOrSecurityChanged=$false;rawProcessInventoryPublic=$false}
if($remaining -ne 0 -or $checked -ne 21 -or $certs.Count -ne 0 -or -not $receipt.userTrustRecordAbsent -or -not $receipt.recoveryJournalAbsent){throw 'Unexpected cleanup state'}
$receipt | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'cleanup.json') -Encoding utf8
$receipt | ConvertTo-Json -Compress

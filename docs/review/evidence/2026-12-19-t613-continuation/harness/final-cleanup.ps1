$ErrorActionPreference='Stop'
$taskRoot='C:/workspace/archscope/.tmp/t613-windows-20261219'
$publicRoot='C:/workspace/archscope/docs/review/evidence/2026-12-19-t613-continuation'
$checked=0
$remaining=0
foreach($case in @('amd64','386','drag-candidate')){
    $sample=Get-Content (Join-Path $taskRoot "$case/.private-before-stop.json") -Raw | ConvertFrom-Json -DateKind String
    foreach($member in $sample.members){
        $checked++
        $memberId=[int]($member.identity.Split('/')[0])
        $entry=Get-CimInstance Win32_Process -Filter "ProcessId=$memberId"
        if($entry -and "$($entry.ProcessId)/$($entry.CreationDate.ToUniversalTime().ToString('o'))" -eq $member.identity){$remaining++}
    }
}
$certs=@(Get-ChildItem Cert:/CurrentUser/Root | Where-Object Subject -Match ArchScope)
$receipt=[ordered]@{
    schemaVersion=1
    observedAt=[DateTime]::UtcNow.ToString('o')
    cases=@('amd64','386','drag-candidate')
    method='Read-only final exact owned PID/creation-time identity recheck and actual CurrentUser Root/trust/proxy recovery paths'
    caseOwnedIdentitiesChecked=$checked
    ownedProcessesRemaining=$remaining
    allArchScopeCurrentUserRootCount=$certs.Count
    userTrustRecordAbsent= -not(Test-Path (Join-Path $env:APPDATA 'ArchScope/captures/ca-trust.json'))
    recoveryJournalAbsent= -not(Test-Path (Join-Path $env:LOCALAPPDATA 'ArchScope/captures/system-proxy.json'))
    rawProcessInventoryPublic=$false
    securitySettingsChangedByThisCheck=$false
    captureCAOrSystemProxyMutatedInThisBatch=$false
}
if($remaining -ne 0 -or $certs.Count -ne 0 -or -not $receipt.userTrustRecordAbsent -or -not $receipt.recoveryJournalAbsent){throw 'Final cleanup state is incomplete'}
$receipt | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $publicRoot 'final-cleanup.json') -Encoding utf8
$receipt | ConvertTo-Json -Compress

param([ValidateSet('amd64','386')][string]$Arch, [ValidatePattern('^[a-z0-9.-]+$')][string]$Batch)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = 'C:\ArchScopeLab\reference-v764'
$machine = Get-CimInstance Win32_ComputerSystem
if ($machine.Name -ne 'ARCHSCOPE-T613' -or $machine.Model -notmatch 'VirtualBox') { throw 'Unexpected guest' }
if (@(Get-NetRoute | Where-Object DestinationPrefix -in '0.0.0.0/0','::/0').Count) { throw 'The guest has a default route' }
$ownedClass = 'Software\Classes\CLSID\{8AE58B7F-E26A-4B0F-98F1-48765C98E71A}'
$vendorClass = 'Software\Classes\CLSID\{D7A90400-DF06-4CDC-88BA-7E684EF650DD}'
$iface = 'Software\Classes\Interface\{C3283F65-5BAE-48F2-A377-E3C684323DE4}'
$desktop = "$root\app-$Arch.exe"
$control = "$root\archscope-control.exe"
$client = if ($Arch -eq 'amd64') { 'reference-client-x64.exe' } else { 'reference-client-x86.exe' }
$manifest = Get-Content -LiteralPath "$root\manifest.json" -Raw | ConvertFrom-Json
foreach ($file in @("app-$Arch.exe",$client,'archscope-control.exe','VendorStandalone.dll','HTTPAnalyzer.dll','matrix.halog','states.halog')) {
    if ((Get-FileHash -LiteralPath "$root\$file").Hash -ne $manifest.files.$file) { throw "Unexpected digest for $file" }
}
function Check-Registry {
    foreach ($hive in @('CurrentUser','LocalMachine')) {
        foreach ($view in @('Registry32','Registry64')) {
            $r = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view)
            try {
                foreach ($key in @($ownedClass,$vendorClass,$iface)) {
                    $existing = $r.OpenSubKey($key)
                    if ($existing) { $existing.Dispose(); throw "COM preflight found an existing registration in $hive/$view" }
                }
            } finally { $r.Dispose() }
        }
    }
}
Check-Registry
$out = "$root\$Batch-$Arch"
New-Item -ItemType Directory -Path "$out\states","$out\matrix" | Out-Null
$result = [ordered]@{ architecture=$Arch; source=$manifest.source; appSha256=$manifest.files."app-$Arch.exe";
    clientSha256=$manifest.files.$client; cleanRegistrationPreflight=$true; passed=$false; cleanup=$false }
$registered = $false
try {
    & $control --register-com $desktop
    if ($LASTEXITCODE) { throw 'Per-user registration failed' }
    $registered = $true
    & "$root\$client" archscope "$root\states.halog" "$root\no-filters" "$out\states" 16 exports
    if ($LASTEXITCODE) {
        $detail = (Get-Content -LiteralPath "$out\states\result.json" -Raw | ConvertFrom-Json).error
        throw "Genuine-state COM comparison could not complete: $detail"
    }
    & "$root\$client" archscope "$root\matrix.halog" "$root\filters" "$out\matrix" $manifest.matrixRows exports
    if ($LASTEXITCODE) {
        $detail = (Get-Content -LiteralPath "$out\matrix\result.json" -Raw | ConvertFrom-Json).error
        throw "Filter/export fixture could not complete: $detail"
    }
    $result.passed = $true
} catch { $result.error = $_.Exception.Message }
finally {
    # Save the per-user COM cleanup result even when a fixture fails.
    try {
        if ($registered) {
            & $control --unregister-com $desktop
            if ($LASTEXITCODE) { throw 'Per-user COM unregistration failed' }
        }
        Check-Registry
        $owned = @(Get-CimInstance Win32_Process -Filter "Name='app-$Arch.exe'" | Where-Object ExecutablePath -eq $desktop)
        foreach ($process in $owned) {
            Stop-Process -Id $process.ProcessId
            Wait-Process -Id $process.ProcessId -Timeout 10 -ErrorAction SilentlyContinue
        }
        $result.ownedDesktopProcessesRemaining = @(Get-CimInstance Win32_Process -Filter "Name='app-$Arch.exe'" | Where-Object ExecutablePath -eq $desktop).Count
        if ($result.ownedDesktopProcessesRemaining) { throw 'Owned COM desktop did not exit' }
        $result.cleanup = $true
    } catch { $result.cleanupError = $_.Exception.Message }
    [IO.File]::WriteAllText("$out\receipt.json", ($result | ConvertTo-Json -Depth 6), [Text.UTF8Encoding]::new($false))
    $result | ConvertTo-Json -Depth 6
}
if (!$result.passed -or !$result.cleanup) { exit 1 }

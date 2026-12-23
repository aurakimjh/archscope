param([ValidateSet('amd64','386','vendor32','vendor64')][string]$Arch,
    [ValidatePattern('^[a-z0-9-]+$')][string]$Batch,
    [ValidateSet('test','test-log','test-progress','test-cadence','test-repeat','test-fast-cadence','test-fast-cadence-settled','cookies')][string]$Mode,
    [ValidateSet(0,32,64)][int]$TargetBits = 0,
    [ValidateSet('fast','paced','large-first','head-first','hold-first')][string]$Pace = 'fast',
    [ValidateSet('standard','observe')][string]$Window = 'standard')
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root = 'C:\ArchScopeLab\live-v764'
if ($env:COMPUTERNAME -ne 'ARCHSCOPE-T613' -or @(Get-NetRoute | Where-Object DestinationPrefix -in '0.0.0.0/0','::/0').Count) { throw 'Unexpected network or guest' }
if ($Mode -ne 'cookies') {
    $deadline = [Diagnostics.Stopwatch]::StartNew()
    $peerReady = $false
    do {
        if (Get-NetIPAddress -IPAddress '192.168.56.93' -ErrorAction SilentlyContinue) {
            # A retained address does not show whether the reattached link can carry HTTP.
            $httpCode = & "$env:SystemRoot\System32\curl.exe" --noproxy '*' --silent --connect-timeout 2 --max-time 3 `
                --output NUL --write-out '%{http_code}' 'http://192.168.56.1/'
            $peerReady = !$LASTEXITCODE -and $httpCode -eq '404'
            if ($peerReady) { break }
        }
        Start-Sleep -Seconds 1
    } while ($deadline.Elapsed.TotalSeconds -lt 30)
    if (!$peerReady) { throw 'The isolated HTTP peer is not ready; capture did not start' }
}
$app = "$root\app-$Arch.exe"
$control = "$root\archscope-control.exe"
$client = if ($Arch -in 'amd64','vendor64') { 'VendorLive-x64.exe' } else { 'VendorLive-x86.exe' }
if (!$TargetBits) { $TargetBits = if ($Arch -in 'amd64','vendor64') { 64 } else { 32 } }
$server = if ($Arch -in 'vendor32','vendor64') { 'original' } else { 'archscope' }
$out = "$root\$Batch-$Arch"
New-Item -ItemType Directory -Path $out | Out-Null
$registered = $false
try {
    if ($server -eq 'archscope') {
        & $control --register-com $app
        if ($LASTEXITCODE) { throw 'Per-user registration failed' }
        $registered = $true
    }
    $clientArgs = @($Mode, $server, $out, $TargetBits, $Pace)
    if ($Window -eq 'observe') { $clientArgs += 'observe' }
    & "$root\$client" @clientArgs
    $testExit = $LASTEXITCODE
    Get-Content -LiteralPath "$out\result.json" -Raw
    if ($testExit) { throw "Typed client failed with $testExit" }
} finally {
    if ($registered) {
        & $control --unregister-com $app
        if ($LASTEXITCODE) { throw 'Owned registration cleanup failed' }
        Get-CimInstance Win32_Process -Filter "Name='app-$Arch.exe'" | Where-Object ExecutablePath -eq $app |
            ForEach-Object { Stop-Process -Id $_.ProcessId }
    }
}

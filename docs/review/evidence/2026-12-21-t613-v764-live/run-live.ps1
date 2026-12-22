param([ValidateSet('amd64','386','vendor32','vendor64')][string]$Arch,[string]$Batch,[ValidateSet('test','test-log','cookies')][string]$Mode)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root = 'C:\ArchScopeLab\live-v764'
if ($env:COMPUTERNAME -ne 'ARCHSCOPE-T613' -or @(Get-NetRoute | Where-Object DestinationPrefix -in '0.0.0.0/0','::/0').Count) { throw 'Unexpected network or guest' }
if ($Mode -ne 'cookies' -and !(Get-NetIPAddress -IPAddress '192.168.56.93' -ErrorAction SilentlyContinue)) { throw 'The isolated peer IP is missing' }
$app = "$root\app-$Arch.exe"
$control = "$root\archscope-control.exe"
$client = if ($Arch -in 'amd64','vendor64') { 'VendorLive-x64.exe' } else { 'VendorLive-x86.exe' }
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
    & "$root\$client" $Mode $server $out
    Get-Content -LiteralPath "$out\result.json" -Raw
} finally {
    if ($registered) {
        & $control --unregister-com $app
        if ($LASTEXITCODE) { throw 'Owned registration cleanup failed' }
        Get-CimInstance Win32_Process -Filter "Name='app-$Arch.exe'" | Where-Object ExecutablePath -eq $app |
            ForEach-Object { Stop-Process -Id $_.ProcessId }
    }
}

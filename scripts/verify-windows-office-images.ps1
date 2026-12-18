# Actual PowerPoint file insertion/save/reopen/render probe using only synthetic
# ArchScope exports. This does not qualify clipboard paste or editable tables.
param([Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:OS -ne 'Windows_NT') { throw 'Native Windows Office is required.' }
$root = Split-Path $PSScriptRoot -Parent
$out = [IO.Path]::GetFullPath($OutputDirectory)
if (Test-Path -LiteralPath $out) { throw 'Use a new output directory.' }
New-Item -ItemType Directory -Path $out -ErrorAction Stop | Out-Null
$report = [ordered]@{
    schemaVersion=1; scope='Actual PowerPoint synthetic SVG/PNG file insertion, save/reopen and render; not clipboard/table/full Office acceptance'
    inputSource='docs/review/evidence/2026-11-16-windows-additional'; inputs=@(); slides=@()
    passed=$false; clipboardTested=$false; editableTablesTested=$false; userDocumentsOpened=$false
    scriptSha256=(Get-FileHash -LiteralPath $PSCommandPath -Algorithm SHA256).Hash.ToLowerInvariant()
}
$app=$null; $deck=$null; $reopened=$null; $ownedStart=$null
function Release-Com($Object) {
    if ($null -ne $Object -and [Runtime.InteropServices.Marshal]::IsComObject($Object)) {
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($Object)
    }
}
try {
    if (@(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count) {
        throw 'A pre-existing PowerPoint process is present; no user instance will be reused.'
    }
    $units=@('samples','bytes','seconds','milliseconds','microseconds','nanoseconds','unknown')
    foreach ($arch in @('amd64','386')) {
        foreach ($unit in $units) {
            foreach ($suffix in @('canvas.svg','svg.png')) {
                $relative="images-$arch/$unit-$suffix"
                $file=Join-Path (Join-Path $root $report.inputSource) $relative
                $report.inputs += [ordered]@{name=$relative;sha256=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()}
            }
        }
    }
    $ownedStart=Get-Date
    $app=New-Object -ComObject PowerPoint.Application
    $processes=@(Get-Process POWERPNT -ErrorAction Stop)
    if ($processes.Count -ne 1 -or $processes[0].StartTime -lt $ownedStart) { throw 'PowerPoint process ownership is ambiguous.' }
    $report.officeFileVersion=(Get-Item -LiteralPath $processes[0].Path).VersionInfo.FileVersion
    $report.ownedProcessWasNew=$true
    $report.officeVersion=[string]$app.Version
    $report.officeBuild=[string]$app.Build
    $app.Visible=-1
    $deck=$app.Presentations.Add(0)
    $deck.PageSetup.SlideWidth=960
    $deck.PageSetup.SlideHeight=540
    foreach ($arch in @('amd64','386')) {
        foreach ($unit in $units) {
            foreach ($suffix in @('canvas.svg','svg.png')) {
                $slide=$deck.Slides.Add($deck.Slides.Count+1,12)
                $title=$slide.Shapes.AddTextbox(1,24,16,900,36)
                $title.TextFrame.TextRange.Text="ArchScope synthetic export: $unit / $arch / $suffix"
                $title.TextFrame.TextRange.Font.Size=20
                Release-Com $title
                $file=Join-Path (Join-Path $root $report.inputSource) "images-$arch/$unit-$suffix"
                $picture=$slide.Shapes.AddPicture($file,0,-1,24,80,-1,-1)
                $picture.LockAspectRatio=-1
                $picture.Width=864
                if ($picture.Height -gt 440) { $picture.Height=440 }
                $picture.Left=(960-$picture.Width)/2
                if ($picture.Width -le 0 -or $picture.Height -le 0) { throw 'Inserted picture has no extent.' }
                $picture.Name="$arch-$unit-$suffix"
                Release-Com $picture
                Release-Com $slide
            }
        }
    }
    $deckPath=Join-Path $out 'synthetic-office-images.pptx'
    $deck.SaveAs($deckPath,24)
    $deck.Close(); Release-Com $deck; $deck=$null
    $reopened=$app.Presentations.Open($deckPath,-1,0,0)
    if ($reopened.Slides.Count -ne 28) { throw 'Saved presentation lost slides.' }
    $renderDir=Join-Path $out 'rendered'
    New-Item -ItemType Directory -Path $renderDir | Out-Null
    foreach ($slide in $reopened.Slides) {
        if ($slide.Shapes.Count -ne 2) { throw 'Saved presentation lost picture or label shapes.' }
        $shapes=@()
        for($index=2;$index -le 2;$index++) {
            $shape=$slide.Shapes.Item($index)
            $shapes += [ordered]@{name=[string]$shape.Name;type=[int]$shape.Type;width=[double]$shape.Width;height=[double]$shape.Height}
            if ($shape.Width -le 0 -or $shape.Height -le 0) { throw 'Reopened picture has no extent.' }
            if (($shape.Name.EndsWith('.svg') -and $shape.Type -ne 28) -or ($shape.Name.EndsWith('.png') -and $shape.Type -ne 13)) { throw 'Picture format changed after reopening.' }
            Release-Com $shape
        }
        $png=Join-Path $renderDir ('slide-{0:D2}.png' -f $slide.SlideIndex)
        $slide.Export($png,'PNG',1920,1080)
        $bytes=[IO.File]::ReadAllBytes($png)
        if ($bytes.Length -lt 1024 -or [BitConverter]::ToString($bytes[0..7]) -ne '89-50-4E-47-0D-0A-1A-0A') { throw 'Office PNG rendering failed.' }
        $width=([int]$bytes[16] -shl 24) -bor ([int]$bytes[17] -shl 16) -bor ([int]$bytes[18] -shl 8) -bor [int]$bytes[19]
        $height=([int]$bytes[20] -shl 24) -bor ([int]$bytes[21] -shl 16) -bor ([int]$bytes[22] -shl 8) -bor [int]$bytes[23]
        if ($width -ne 1920 -or $height -ne 1080) { throw 'Office PNG dimensions differ from the requested slide.' }
        $report.slides += [ordered]@{number=[int]$slide.SlideIndex;shapes=$shapes;renderWidth=$width;renderHeight=$height;renderSha256=(Get-FileHash -LiteralPath $png -Algorithm SHA256).Hash.ToLowerInvariant()}
        Release-Com $slide
    }
    $reopened.Close(); Release-Com $reopened; $reopened=$null
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip=[IO.Compression.ZipFile]::OpenRead($deckPath)
    try {
        $embedded=@()
        foreach($entry in $zip.Entries) {
            if ($entry.FullName -notmatch '^ppt/media/.*\.(png|svg)$') { continue }
            $stream=$entry.Open(); $sha=[Security.Cryptography.SHA256]::Create()
            try { $embedded += [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
            finally { $sha.Dispose(); $stream.Dispose() }
        }
        $report.embeddedOriginalsMatched=@($report.inputs | Where-Object { $embedded -contains $_.sha256 }).Count
        $report.svgByteRewritingObserved=$report.embeddedOriginalsMatched -ne 28
    } finally { $zip.Dispose() }
    $readback=& python (Join-Path $PSScriptRoot 'readback-office-images.py') --deck $deckPath --source (Join-Path $root $report.inputSource)
    if ($LASTEXITCODE -ne 0) { throw 'Office SVG/PNG semantic readback failed.' }
    $report.semanticReadback=$readback | ConvertFrom-Json
    if (-not $report.semanticReadback.passed) { throw 'Office semantic readback did not pass.' }
    foreach($inputFile in $report.inputs) {
        $file=Join-Path (Join-Path $root $report.inputSource) $inputFile.name
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $inputFile.sha256) { throw 'Original export file changed.' }
    }
    $report.sourceFilesUnchanged=$true
    $report.privateDeckSha256=(Get-FileHash -LiteralPath $deckPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $report.privateDeckPublished=$false
    $report.passed=$true
} catch {
    $report.error='Native Office probe did not complete; inspect the local private error and any blocked Office UI.'
    $_ | Out-String | Set-Content -LiteralPath (Join-Path $out '.private-error.txt') -Encoding utf8
} finally {
    foreach($presentation in @($reopened,$deck)) {
        if ($null -ne $presentation) { try { $presentation.Saved=-1; $presentation.Close() } catch {}; Release-Com $presentation }
    }
    $report.closedOwnedApplication=$false
    if ($null -ne $app) {
        try {
            if ($app.Presentations.Count -eq 0) { $app.Quit(); $report.closedOwnedApplication=$true }
        } catch {}
        Release-Com $app
    }
    $report | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $out 'result.json') -Encoding utf8
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    Write-Output ([ordered]@{passed=$report.passed;slides=$report.slides.Count;closedOwnedApplication=$report.closedOwnedApplication} | ConvertTo-Json)
}
if (-not $report.passed -or -not $report.closedOwnedApplication) { exit 1 }

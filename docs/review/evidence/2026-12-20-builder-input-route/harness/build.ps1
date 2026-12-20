param([string]$Label='pointer',[string[]]$Architectures=@('amd64'),[switch]$Trace)
$ErrorActionPreference='Stop'
$task='C:/workspace/archscope/.tmp/t613-pointer-route-20261220'
$location=Get-Location
$oldArch=$env:GOARCH;$oldBuild=$env:VITE_APP_BUILD;$oldTrace=$env:VITE_T613_DRAG_TRACE;$oldCGO=$env:CGO_ENABLED
try {
    $buildID="e948fd86-$Label"
    if($Label -eq 'production'){
        if(git -C C:/workspace/archscope diff -- apps/engine-native){throw 'Production source must be committed'}
        $buildID=git -C C:/workspace/archscope rev-parse HEAD
    }
    $env:VITE_APP_BUILD=$buildID
    if($Trace){$env:VITE_T613_DRAG_TRACE='1'}else{Remove-Item Env:VITE_T613_DRAG_TRACE -ErrorAction SilentlyContinue}
    Set-Location C:/workspace/archscope/apps/engine-native/cmd/archscope-app/frontend
    npm run build *> (Join-Path $task "$Label-frontend.txt")
    if($LASTEXITCODE -ne 0){throw 'Frontend build failed'}
    Set-Location C:/workspace/archscope/apps/engine-native
    $env:CGO_ENABLED='0'
    $buildTags='production'
    if($Label.StartsWith('native-pointer')){$buildTags='production,t613_trace'}
    foreach($architecture in $Architectures){
        $env:GOARCH=$architecture
        node cmd/archscope-app/build/windows/build.mjs -tags $buildTags -trimpath -buildvcs=false -ldflags "-s -w -H windowsgui -X main.desktopBuildCommit=$buildID" -o (Join-Path $task "$Label-$architecture.exe") ./cmd/archscope-app *> (Join-Path $task "$Label-$architecture.txt")
        if($LASTEXITCODE -ne 0){throw "Native build failed: $architecture"}
    }
    Write-Output "Build completed: $Label ($Architectures) trace=$Trace"
} finally {$env:GOARCH=$oldArch;$env:VITE_APP_BUILD=$oldBuild;$env:VITE_T613_DRAG_TRACE=$oldTrace;$env:CGO_ENABLED=$oldCGO;Set-Location $location}

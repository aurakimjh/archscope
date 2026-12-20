$ErrorActionPreference='Stop'
$task='C:/workspace/archscope/.tmp/t613-pointer-route-20261220'
$location=Get-Location;$oldBuild=$env:VITE_APP_BUILD;$oldTrace=$env:VITE_T613_DRAG_TRACE
$checks=@()
try {
    Set-Location C:/workspace/archscope
    if(git diff 2fbe8eee -- apps/engine-native){throw 'Unexpected product change after restoring probes'}
    Set-Location apps/engine-native/cmd/archscope-app/frontend
    $env:VITE_APP_BUILD='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1'
    Remove-Item Env:VITE_T613_DRAG_TRACE -ErrorAction SilentlyContinue
    npm run test:state *> (Join-Path $task 'final-state.txt')
    $checks+=@{command='npm run test:state';exitCode=$LASTEXITCODE;log='final-state.txt'}
    if($LASTEXITCODE -ne 0){throw 'State tests failed'}
    npm run build *> (Join-Path $task 'final-frontend.txt')
    $checks+=@{command='npm run build';exitCode=$LASTEXITCODE;log='final-frontend.txt'}
    if($LASTEXITCODE -ne 0){throw 'Restored production frontend build failed'}
    Set-Location C:/workspace/archscope
    node scripts/test-http-parity-report.mjs *> (Join-Path $task 'final-parity-contract.txt')
    $checks+=@{command='node scripts/test-http-parity-report.mjs';exitCode=$LASTEXITCODE;log='final-parity-contract.txt'}
    if($LASTEXITCODE -ne 0){throw 'Parity report contract test failed'}
    @{schemaVersion=1;productSourceCommit='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1';checks=$checks;completed=$true} | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $task 'checks.json') -Encoding utf8
    Write-Output 'Restored-source state tests, frontend production build and unchanged parity-report contract checks passed.'
} finally {$env:VITE_APP_BUILD=$oldBuild;$env:VITE_T613_DRAG_TRACE=$oldTrace;Set-Location $location}

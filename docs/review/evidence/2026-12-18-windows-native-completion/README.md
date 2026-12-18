# Windows native suite completion — 2026-12-18

Baseline: `c5c2ba6c8fe95df80dc0f9be62b1898bd2a89c8b`, with the test-only
checkout comparison correction in this commit. This session can query native
CIM, TCP owner tables and the per-user COM registry. Earlier managed-session
access-denied receipts remain historical evidence.

| Run | Passing packages | Failing packages | Packages without tests |
|---|---:|---:|---:|
| Initial amd64 | 131 | 1 | 4 |
| Corrected amd64 full suite | 132 | 0 | 4 |
| Guarded 386 full suite | 132 | 0 | 4 |

The initial failure was `TestT630AssetBundleIdentityAndExclusiveOwnership`:
the optional sibling `projects-assets` checkout has Git LF blobs and Windows
CRLF working files. Its schema has identical LF content to the embedded
schema. Normalize only CRLF in that optional checkout comparison. Embedded
contract bytes must still match the original exact SHA-256 manifest; no
contract, sibling repository, product behavior or digest was changed.

Both full suites execute the native COM registration/remoting tests successfully.
The separately enabled real Windows resolver measurement confirms the exact
current PID/start identity for all 50 samples on each architecture. Latencies
are measurements, without a newly invented acceptance budget.

Reproduce from `apps/engine-native`:

```powershell
go test -json ./...
$env:GOARCH='386'
node cmd/archscope-app/build/windows/test.mjs -json ./...
$env:ARCHSCOPE_RUN_RESOLVER_PERF='1'
node cmd/archscope-app/build/windows/test.mjs -count=1 -v ./internal/capture/procmap -run '^TestWindowsResolverCostMeasurement$'
```

Repeat the resolver command with `GOARCH=amd64`. The guarded runner uses the
existing pinned Wails x86 compatibility adaptation. Full-suite summaries,
explicit skipped tests, COM cases, source and schema digests, and both resolver
measurements are in [native-suites.json](native-suites.json). Raw logs remain
private scratch files. A full unit-suite pass does not establish vendor-client,
Office, actual installer/driver, physical input or independent acceptance.
All numbered task states remain unchanged. The earlier source/evidence bundle
was successfully committed and pushed as `c5c2ba6c`; its historical permission
errors no longer describe this session's Git access.

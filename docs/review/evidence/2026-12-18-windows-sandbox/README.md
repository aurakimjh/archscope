# Windows follow-up — 2026-12-18

Status: **SCOPED_NATIVE_VERIFIED / FULL_ACCEPTANCE_BLOCKED**. This run used the
managed Windows x64 desktop sandbox, not an unrestricted Windows host. GitHub
main and the local tested baseline were identical at `e607699e6d6ff0c86f12f27b551d2e760c63e72c`.
The source change is limited to the system-proxy test runner and its regression;
product capture, privilege, persistence and memory policies remain unchanged.

## Ordered test inventory

| Stage | Result | Observation / remaining gate |
|---|---|---|
| 1. Build and regression | PARTIAL | Frontend state/build, amd64 vet, production and layoutaudit x64/x86 builds, 94 Node cases, 14 scoped 386 packages and tagged bridge/receipt tests pass. Full non-race amd64 suite: 119 passing, 13 failing, 4 no-test packages. |
| 2. Automatic system proxy | BLOCKED | Fix raw-mode terminal failure; four verifier cases and Go system-proxy unit tests pass. Actual retry initializes controller, reads original proxy flags9, then cannot find Chrome. Capture/stop/crash cases NOT_RUN, no CA install or proxy change. |
| 3. JVM/GC | SCOPED PASS | Each architecture: two producer-shaped HTML files 10 samples each; two synthetic repeated dump files, 20 correctly labeled rows each. Native x64 WebView2 CDP mouse movement gives all nine GC tooltips with exact timestamps/durations. Physical file drop, original user inputs and live JDK25 attach remain open. |
| 4. Ribbon and languages | SCOPED PASS | Updated publisher/runner x64/x86: three viewport runs each, five locales, three themes, 21 routes reachable. Scope is WebView2 viewport/zoom; OS DPI observed at100% only. |
| 5. Renderer allocation diagnosis | BLOCKED | Mandatory Windows PowerShell process sampler returns AuthorizationManager UnauthorizedAccess; aggregate-only Node probe regression passes. No native allocation cause established. |
| 6. Ordinary memory revalidation | NOT_RUN | Cannot qualify memory without process sampling; original body-rich tree slopes4.801/8.764 MiB/cycle fail at original4 MiB budget. No forced GC, budget change or speculative product fix. |
| 7. Charts/export | SCOPED PASS | Seven units each in x64/x86 actual Canvas/SVG rendering; no native Save, Office, entire view/export matrix or durable-store acceptance. |
| 8. Physical Windows UI | PARTIAL | Native renderer geometry and language labels covered. Actual OS125/150% DPI, IME composition, physical keyboard and drag/drop, fluent-speaker review remain. |
| 9. COM Automation | BLOCKED | Four native registration/remoting tests fail Access is denied; the remaining package is not treated as PASS. Clean-host/vendor contracts stay open. |
| 10. WinDivert | NOT_RUN | No driver install, service/other-session reach test or OS security-policy change in this sandbox. |
| 11. Installer/upgrade | BLOCKED | Distribution store tests encounter root rename denial; no actual installation, official signer or RC upgrade attempted. |
| 12. Final acceptance | PARTIAL | Scoped receipts and original failures preserved. No stable release, independent PASS, or numbered-task closure. |

## Reproduction and evidence boundaries

The source and binary hashes and aggregate readbacks are in [validation.json](validation.json).
The initial raw-mode `setRawMode EPERM` was reproduced in the interactive Windows
terminal and prevented the runner from completing its cleanup/report. The fix
uses line-oriented readline and keeps cleanup eligible even if closing the
operator prompt fails; a fake TTY refusing raw-mode verifies the prompt works.
The subsequent real invocation emitted a complete NOT_RUN report without
cleanup error. No actual proxy mutation or CA installation was reached.

The full Go suite's file failures were independently reproduced with an owned
minimal Go fixture: `os.OpenRoot(...).Rename("a", "b")` returns invalid handle;
`os.Rename` succeeds, but both `Root.Link` and `os.Link` return Access is denied,
in both sandbox Temp and the project scratch directory. Separately,
`ARCHSCOPE_RUN_RESOLVER_PERF=1` native resolver measurement reports
`GetExtendedTcpTable IPv4: Access is denied`. The actual proxy E2Es show
unattributed/dropped rows; this is not a license to weaken fail-closed attribution.
Four COM tests report registration permissions denied. Root-relative durable
storage, hardlink no-replace publication, and native process identity must be
retested on an unrestricted Windows host, not redesigned around sandbox denial.

Examples of reproducing the verified scopes from the repository root, with a
new output directory each time:

```powershell
# Build frontend first from the pinned dependency tree.
cd apps/engine-native/cmd/archscope-app/frontend
npm run test:state
npm run build
cd ..
$env:GOARCH='amd64' # Repeat 386 with the guarded Windows runner.
node build/windows/build.mjs -tags production,layoutaudit -trimpath -buildvcs=false -o <new-layout-exe> .
cd ../../../..
node scripts/verify-windows-ribbon.mjs <new-layout-exe> <new-evidence-dir>
node --test scripts/test-windows-system-proxy.mjs scripts/test-native-receipt.mjs scripts/test-renderer-memory-probe.mjs scripts/test-desktop-memory-checks.mjs scripts/test-desktop-soak-checks.mjs
```

For the native JVM screen, the producer-shaped HTML records are those in
`internal/profiler/html_test.go` (`TestHtmlProfilerCanvas`); repeat the
`internal/analyzers/multithread/testdata/jvm-signals-jstack.txt` fixture 20 times
with distinct one-second timestamps and a synthetic PID header for jcmd.
Adapt the already tracked November 19 `native-check.js` fixture directory to
the owned scratch folder and use the layoutaudit environment and distinct
automation descriptor profiles. The actual JDK25 `jcmd Thread.print -l` test
timed out after12seconds; the owned Java child was terminated. The synthetic
drop tests exercise real engine/result pages but not Windows Explorer delivery.

The initial x64 GC synthetic mousemove failed to display a tooltip, and first
CDP setup timed out. The second owned WebView2 CDP run selects English via the
ordinary Settings page, drops the four GC lines from the November 19 analysis
receipt, and uses `Input.dispatchMouseEvent` to move across chart coordinates.
The exact successful [CDP harness](gc-cdp-check.mjs) accepts a new absolute
scratch directory containing `gc.log` (the four raw GC lines) and
`archscope-cdp-amd64.exe` (build with `production,t581e2e` and the tested commit).
It leaves the dedicated profile and writes `gc-cdp-2.json` in that directory.
All nine exact tooltip checks passed; CDP events are not physical OS pointer
acceptance. The chart-unit checks use the existing `verify-chart-units-native.js`
with a synthetic `Root;work 1000000` collapsed fixture and `exports: []` (render
only). No Save dialog or Office insertion is claimed.

All numbered task states and the independent CONDITIONAL verdict are preserved.
Private scratch profiles, controller credentials, fixture-local paths and raw
logs are excluded from the published evidence. The next meaningful action is
to repeat blocked stages in an unrestricted/isolated Windows host with explicit
operator participation for Chrome/CA and authorized driver/installer work.

At the end of this sandbox run, the tracked changes and evidence were saved
locally. Local Git metadata was read-only (fetch denied) and the GitHub
integration returned 403 `Resource not accessible by integration` when creating
the commit blob. No remote commit or push was inferred. A permitted Git session
must commit the two test scripts, `work_status.md` and this evidence directory.

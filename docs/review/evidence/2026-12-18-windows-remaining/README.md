# Windows remaining verification and multi-process capture UI — 2026-12-18

Baseline: `e607699e6d6ff0c86f12f27b551d2e760c63e72c`, with working-tree changes.
The new UI always exposes CA trust state in the main controls. Clicking the
state opens the consent and CA setup card; consent alone never installs a
certificate. No purchased certificate is required.

In automatic Windows proxy mode, a process checkbox explicitly changes the
recording scope to Selected processes. Multiple PID/start-time identities
accumulate, including additive browser groups. Search, refresh, selection
count and removable chips distinguish discovered and selected processes.
Clearing all choices disables Start instead of silently widening capture.
An exited selection is visible and prevents Start until removed. Capture
scope is locked while active. The backend still forwards out-of-scope
proxy traffic without recording it; process discovery is not traffic coverage.

## Native validation

| Check | amd64 | 386 |
|---|---|---|
| Production executable build | PASS | PASS (guarded Windows runner) |
| Real owned Windows WebView2 / Chrome multi-selection and CA UI | 14/14 PASS | 14/14 PASS |
| Selected-process admission and out-of-scope forwarding tests | PASS | PASS |
| CA absent screenshot | [amd64](ca-absent-amd64.png) | [386](ca-absent-386.png) |
| Two selected processes screenshot | [amd64](multi-selected-amd64.png) | [386](multi-selected-386.png) |
| Full UI receipt | [amd64](selection-amd64.json) | [386](selection-386.json) |
| Native responsive ribbon before this UI change | Three sizes PASS | Three sizes PASS |

The owned Chrome is launched with an isolated profile. The harness checks
default scope, direct multi-selection, a PID search retaining hidden choices,
additive browser selection, refresh, removal, clear, exited-process
blocking, explicit proxy compatibility, CA consent enabling Install,
and unchanged session status. It never clicks Install CA or Start Capture.
Frontend state and production compilation pass; 103 Node regressions pass.
An unguarded x86 Go build reproduced the known Wails POINT callback panic;
the project's pinned `build/windows/build.mjs` guard fixes that issue for
the tested x86 builds. No Wails dependency or application security policy
was modified. The screenshots are Korean; translations are supplied for
all five locales.

## Other Windows acceptance still open

| Task | This run | Outstanding |
|---|---|---|
| T-601 | Multi-selection/CA UX and process discovery PASS; ordinary operator Chrome receipt previously found Chrome but failed CA preflight; latest operator receipt pending | Actual HTTPS traffic capture, trusted CA, normal and forced proxy restoration |
| T-627 | Native ribbon and scoped renderer/export tests; focused chart export PASS on amd64 and guarded 386 | Full native export and application/Office matrix |
| T-663 | Three native viewports on each architecture, all five locales and three themes | Physical DPI/keyboard/independent acceptance |
| T-664 | Native locale layout; frontend translated labels compile | Human linguistic/IME/physical font/DPI acceptance |
| T-611 | 386 scoped process/certstore/automation tests PASS; common-engine stream/proxy tests PASS; stand-alone native fixture FAIL (fixture store mismatch) | Qualifying local store, COM registration, vendor client and parity |
| T-613 | Memory sampler unavailable in managed session; prior body-rich FAIL retained | Full ordinary memory workloads and other parity gates |

Full amd64 Go test: 119 packages passed, 13 failed and 4 had no tests;
amd64 vet and 16 scoped x86 Go packages passed. The full run still exhibits
filesystem hardlink/root-relative rename, TCP owner lookup and COM access
limitations. Do not turn the failing or unverified acceptance rows into PASS.
The x64 stand-alone fixture did not finish (zero qualified cases of sixteen).
Actual Chrome HTTPS/restore has not been qualified: the earlier ordinary
receipt reported `chromeCapture=FAIL`, `normalStop=NOT_RUN`,
`forcedExit=NOT_RUN` at CA preflight. No private profiles, control tokens
or raw logs are included in these receipts.

## Reproduce

Build the frontend, then from `apps/engine-native` use the project Windows
build runner, `GOARCH=amd64` or `386`, `production,t581e2e`, `-trimpath`,
`-buildvcs=false` and baseline build commit via `-ldflags`.
For each architecture run with distinct fresh scratch directories:

```powershell
node docs/review/evidence/2026-12-18-windows-remaining/native-selection-check.mjs <CDP-exe> <Chrome-exe> <fresh-dir> amd64
```

Repeat with `386`. Use production-only (no CDP tag) builds for operator
testing. For actual HTTPS acceptance, follow the interactive
`scripts/verify-windows-system-proxy.mjs` workflow, including the temporary
CA trust prompt and controlled Chrome URL. Do not manually start capture
inside that verifier. The user may instead launch the ordinary binary to
manually select multiple PIDs and start capture; that is not the automated
normal/forced restoration test.

See [validation summary](validation.json). Numbered statuses unchanged:
243 DONE, 5 REVIEW, 1 PENDING, 2 TODO.

Publication: `git add` failed with permission denied creating `.git/index.lock`
in the managed session. Source and evidence remain in the working tree;
no commit or push was made. Scratch executables and private output are not
intended for the commit.

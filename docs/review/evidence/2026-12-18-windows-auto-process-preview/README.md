# Automatic Windows proxy process-preview UI - 2026-12-18

**LOCALLY_VERIFIED (scoped).** Based on `e607699e6d6ff0c86f12f27b551d2e760c63e72c`
with the working-tree source change. The user requested process discovery
without changing the default recording scope or waiting for CA installation.

The automatic Windows proxy now displays an initially expanded, collapsible
read-only list for broad recording scopes. Process name, PID, start time,
count, refresh, and loading/empty/error states are separate from the capture
policy. The selected scope retains the existing checkbox and browser
controls. Other capture backends keep their original selection behavior.
The asynchronous discovery ignores superseded requests and never starts
capture or installs a CA. New strings cover English, Korean, Japanese,
Simplified Chinese, and Traditional Chinese.

| Verification | amd64 | 386 |
|---|---|---|
| Guarded tagged production executable | PASS | PASS |
| Owned WebView2 process-preview checks | 9/9 | 9/9 |
| Own Chrome row in default current-user-session scope before CA consent | PASS | PASS |
| Refresh removes exited Chrome | PASS | PASS |
| Korean actual UI screenshot | [x64](automatic-preview-amd64.png) | [x86](automatic-preview-386.png) |

Frontend state/type regression and production build passed, as did all five
system proxy verifier Node cases. The actual WebView2 checks use the owned
application, controlled headless Chrome with a fresh profile, and CDP
DOM interaction. They confirm default read-only scope, collapse/expand,
counted rows, Chrome identity, refresh, all-sessions scope, selected
checkboxes, return to read-only, explicit proxy compatibility, and an
unchanged session. No capture/HTTPS inspection, CA trust, or proxy setting
change took place. Korean UI was inspected on both architectures; the
other locales have catalog entries but were not independently reviewed.

Receipts: [amd64](preview-amd64.json), [386](preview-386.json),
[validation and source hashes](validation.json).

## Reproduction

Build frontend at the tested working tree, then use the guarded Windows
runner with `GOARCH=amd64` / `386`, tags `production,t581e2e`,
`-trimpath -buildvcs=false`, and `-ldflags "-X main.desktopBuildCommit=<baseline>"`.
For each architecture, run with a separate fresh owned directory:

```powershell
node docs/review/evidence/2026-12-18-windows-auto-process-preview/native-preview-check.mjs <CDP-exe> <Chrome-exe> <fresh-dir> amd64
```

Repeat with 386. The harness launches only a controlled Chrome and
application, uses the validated owned loopback descriptor/CDP endpoint,
and writes `preview-result.json` and `automatic-preview.png` into the
scratch directory. Do not publish private profiles/control credentials.

T-601 remains REVIEW: the actual HTTPS capture/CA trust and normal/forced
system proxy restoration are still not qualified. The UI improvement is
verified independently of those gates and does not close any numbered task.

The English and Korean user guides also describe the read-only list and
distinguish process detection from successful traffic capture. The latest
remote main still matches the baseline. Git fetch/add cannot write
`.git/FETCH_HEAD` / `.git/index.lock`; the GitHub connector's latest
create-blob attempt returned 403. No commit or push was made. All edits
remain local, with raw output profiles/logs excluded from the intended
commit.

The ordinary production (no CDP test tag) amd64 and 386 executables
also build successfully from the same working tree. Their hashes are in
validation.json. Local scratch executables are not repository or release
artifacts; the native 9/9 receipts use the tagged owned WebView builds.

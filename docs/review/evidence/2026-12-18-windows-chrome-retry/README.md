# Windows Chrome HTTPS and system proxy follow-up - 2026-12-18

The local baseline and current remote main are identical at
`e607699e6d6ff0c86f12f27b551d2e760c63e72c`.
The Windows managed session has Chrome installed in Program Files (x86),
but its process listing reported zero Chrome processes before and after
the operator explicitly confirmed that Chrome was open on the physical PC.

| Check | Result |
|---|---|
| Windows x64 production build with embedded source commit | PASS |
| Read current managed-session WinINet proxy flags | PASS (9, no manual proxy or PAC) |
| Proxy verifier Node regression | 5/5 PASS (includes new CA instruction regression) |
| Managed Chrome HTTPS capture | NOT_RUN |
| Managed normal stop recovery | NOT_RUN |
| Managed forced exit recovery | NOT_RUN |
| Managed post-preflight flags/journal | flags 9, no recovery journal |

The [first preflight receipt](first-attempt.json) used the previously built
production executable; its controller reported an unknown embedded commit.
A fresh production executable was then built with the explicit baseline
commit, using the guarded Windows runner. The
[second preflight receipt](after-operator-opened-chrome.json) reports the
correct embedded commit and binary SHA256. Both attempts stopped at Chrome
process availability before the test CA prompt or any proxy start.
There was no managed-session CA installation, no proxy mutation, no
capture, and no cleanup error. The equal flags and absent recovery journal
are a read-only check, not a restoration test.

The operator confirmed Chrome was open outside the managed execution
session. A conventional Windows PowerShell run on the physical PC is
therefore requested, using the fresh production executable:

```powershell
cd C:\workspace\archscope
node scripts/verify-windows-system-proxy.mjs --exe .tmp/windows-20261218-chrome-retry/archscope-amd64.exe --out output/http-system-proxy
```

Follow the verifier's CA and Chrome prompts in the dedicated test instance.
Use only the tagged test URL in a nonsensitive tab. After both stop
scenarios, confirm normal Chrome navigation and check CA removal.
The [first ordinary PowerShell receipt](operator-ca-not-installed.json)
confirms the same embedded commit and reaches the CA precondition:
`chromeCapture=FAIL` because the CA record was not installed, with both
recovery cases NOT_RUN. Because Chrome availability is asserted before
that stage, this demonstrates that actual Windows PowerShell and ArchScope
can see Chrome. The managed PowerShell process list contains only three
processes and CIM is denied; the two environments are not equivalent.

The operator reported no CA installation guidance, so the verifier prompt
now identifies the collapsed Review capture settings, consent checkbox,
Install CA button and trusted state, and instructs the operator not to
start capture manually. A new regression verifies the order and wording.
The prompted retry remains pending; no successful HTTPS capture or recovery
is inferred from the first operator receipt.

Git fetch and add still return permission denied for .git/FETCH_HEAD
and .git/index.lock, and the GitHub connector create-blob request again
returned 403. No commit or push has been made.

## Direct native process picker follow-up

A separate owned WebView2 build (`production,t581e2e`, the same embedded
commit) and isolated, headless Chrome profile verified the actual renderer
without CA installation or proxy mutation. The default current-user-session
scope does not display the process picker. Switching to Selected processes
queries the native process list and shows the real owned Chrome PID, its
start time, and the owned ArchScope application even before CA consent.
The final run shows 11 rows including Chrome, then 10 after the short-lived
Chrome exits; an additional refresh excludes the exited PID. The app's
native process controller independently observed the owned Chrome.
The [actual screenshot](selected-processes.png) shows the automatic Windows
proxy backend and selected process rows, with Chrome explicitly visible.
See [final UI receipt](process-ui-final.json) and
[earlier Chrome-detected receipt](process-ui-chrome-detected.json).

The first two harness attempts had an overly broad default-picker selector;
the third sampled Chrome before renderer initialization and found no Chrome
row. The fourth proved that the sandbox's launched Chrome exits before
refresh (exit code 4294930433), while other rows remain available. These
receipts are retained. Launching the owned Chrome after renderer readiness
successfully verifies Chrome visibility on the next two attempts. This is
a scoped native process-picker PASS, not actual HTTPS capture. No capture
start, CA installation, user-profile access, or proxy change occurred in
this read-only follow-up.

Reproduction: use [process-ui-check.mjs](process-ui-check.mjs) with the
prior pinned CDP build, installed Chrome executable and a fresh scratch
directory. Keep the actual operator-run capture isolated and avoid concurrent
system proxy tests:

```powershell
node docs/review/evidence/2026-12-18-windows-chrome-retry/process-ui-check.mjs <CDP-build> <Chrome-exe> <fresh-scratch-dir>
```

# Windows local capture completion — 2026-12-18

Baseline: `c5c2ba6c`, with the live-list usability change in this commit.
Owned production and guarded x86 WebView2 builds use the pinned project runner.
No machine dump-policy override, global proxy route or CA installation is part
of these local HTTP fixtures. Real Chrome HTTPS is a separate operator run.

| Actual native fixture | amd64 | 386 |
|---|---|---|
| Exact standalone response/store/PID/selection round trip | 4 automated cases PASS | 5 automated cases PASS, including bodies |
| Desktop metadata, two selected client processes | 18/18 PASS | 18/18 PASS |
| Desktop body-required mode | NOT_RUN_SEC10_UNAVAILABLE | 19/19 PASS |

Both standalone runs verify exactly two responses and persisted exchanges,
zero drops/unattributed/parse failures, and confirmed PID/start-time identity.
Redirect/103 informational response and save/open selection checks pass. The
remaining standalone parity-contract cases are still UNVERIFIED; a successful
automated subset is not a complete 16-case or native-observation verdict.

The initial desktop run reaches real attributed requests, but its geometry
assertion fails. Two issues are addressed and the original/intermediate
receipts are preserved:

- The selected-process list formerly stayed expanded while recording and used
  much of the request workspace. It now collapses when recording starts, keeps
  count/chips, and can be expanded for locked read-only inspection. Choosing
  selected-process scope before capture opens the list again.
- The verifier measured the entire scrollable tab content instead of the
  visible detail split pane. Long headers can legitimately extend beyond the
  viewport inside that scrolling pane. It now checks the actual pane boundary,
  its original 160px minimum, and the selected row's visibility in the grid.
  This corrects a test false-negative without claiming all content fits at once.

Both final native metadata runs additionally prove automatic collapse, explicit
reopening with locked choices, process filters, selection stability, normal
stop, finalized analysis and reopened selected headers. At 1264x761, the detail
pane ends at 722.5px and the selected row fits inside the grid. The screenshots
show the actual final [amd64](recording-amd64.png) and [386](recording-386.png)
workspace. Screenshots are not physical keyboard/DPI acceptance.

The x86 default SEC-10 preflight permits the explicit body fixture; both owned
process bodies are inspected. The x64 preflight does not permit body capture,
so its body fixture stops before capture. No threshold, privilege, dump policy,
process-admission rule or security gate was weakened to get a PASS.

Frontend state/production build, 111 Node regressions and the translation
checker pass (2218 required phrases for each added locale). Source/binary
digests, exact counter checks, per-case standalone verdicts, sanitized desktop
receipts and prior failures are in [validation.json](validation.json).

Reproduce from repository root with fresh output directories:

```powershell
node scripts/verify-http-standalone.mjs --exe <production-exe> --out <new-out>
node scripts/verify-http-desktop.mjs --exe <production-t581e2e-exe> --out <new-out> --metadata-only
node scripts/verify-http-desktop.mjs --exe <production-t581e2e-exe> --out <new-out>
```

Repeat each architecture with its matching executable. The UI build embeds
`c5c2ba6c8fe95df80dc0f9be62b1898bd2a89c8b+live-layout`; exact changed source
digests bind the working tree. Standalone baseline/source commits match.
T-601/T-611/T-613 and other numbered states are not closed: actual Chrome
HTTPS/normal and forced restoration, vendor/Office/reference interop, full
body/durable-store parity, memory and independent acceptance remain separate.

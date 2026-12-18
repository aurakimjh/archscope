# Windows certificate-consent visibility — 2026-12-18

The operator reports that the root-CA warning can appear behind other windows.
The current [CryptoAPI store mutation](https://learn.microsoft.com/en-us/windows/win32/api/wincrypt/nf-wincrypt-certaddcertificatecontexttostore)
has no owner-HWND argument. The backend now locks its calling OS thread during
the operation and watches for a newly created visible `#32770` dialog on that
same thread. Existing windows, hidden windows, non-dialog windows and repeated
presentation are excluded. The watcher stops with the operation or after its
30-second deadline.

The presenter requests normal foreground placement once. If Windows rejects
that request, it flashes the window for attention; it does not force a global
always-on-top state or bypass foreground restrictions. It never sends keys,
clicks a button, dismisses a dialog, modifies its text or disables Windows
security consent. Installation, removal, denial and failure still use the
original CryptoAPI result.

The filtering and prompt-watcher lifecycle tests pass on amd64 and guarded x86;
amd64 vet passes. The Windows callback registry is bounded to synchronous
enumerations and released afterward, avoiding retained Go-pointer callback
state and per-enumeration native callback leaks. Actual operator observation of
the new certificate warning follows separately; no native foreground PASS is
asserted at this checkpoint.

## Operator observation and CA-status correction

The operator now confirms that the new install warning appears in front and
personally approves it; actual trusted certificate/record are verified. Before
the verifier's preflight resumes, a capture is already running for a selected
non-Chrome process. The verifier correctly refuses to start its Chrome cases.
That setup is [cancelled before those cases](interrupted-preflight.json), rather
than reported as a successful Chrome run.

The ad-hoc stop response ends prematurely and the session is independently
observed recoverable with zero rows. Actual CA/trust-record absence, flags9,
no server/PAC/journal and owned-process cleanup are verified; no timed-stop
PASS is claimed. The ad-hoc PowerShell client did not explicitly bypass its
configured proxy; the clean retry uses the verifier's direct control transport.
No sole timeout cause is asserted. [Cleanup receipt](preflight-interference-cleanup.json)
retains the distinction.

This exposes a separate UI defect: after remote stop removes the CA, the badge
still says trusted. The session-stopped event precedes separate CA-removal
consent, so observing that event alone cannot reliably refresh trust. The
service now emits `capture:ca-status` after install/removal actually finishes,
and the panel subscribes with matching cleanup. Existing labels and security
decisions remain. A native stopped-UI checkpoint is added to the verifier so
the actual absent label can be inspected before forced-exit testing.

## Latest native retry: capture passes, deletion consent still pending

The [48b8cceb native retry](native-ca-refresh.json) passes actual owned Chrome
HTTPS capture and body capture: tagged GET200, confirmed Chrome process identity,
16 request/10 response headers, 89.179ms, gzip37703 transferred/235394 decoded
bytes, and a230650-byte redacted inline preview. The independent Chrome
observation confirms HTTP200 with cache disabled and no service-worker response.

The control request times out while Windows is still showing the separate
root-store deletion consent for SHA1
`8C9EA4D3CE3053F446CDB727B37CF4674BF11FA7`. Normal stop is FAIL and forced exit
is NOT_RUN; this receipt is not an all-cases PASS. The CA is still present at
this checkpoint. Proxy flags9/no server/PAC and absent recovery journal are
independently observed, without inventing a timed recovery value lost by the
failed request. The verifier now retains independently completed recovery in
its report even when the stop request fails; the stop failure remains a failure.
Its ten focused regression cases pass.

The deletion dialog is initially behind Codex and is explicitly raised for
the operator without pressing a consent button. Foreground placement remains
best effort under Windows focus restrictions. Final CA absence and native
absent-badge inspection remain pending manual deletion at this checkpoint.

## Completed after operator deletion

The operator approves the separate deletion. The actual stopped48b8cceb window
now exposes `임시 캡처 CA: 미설치` in its badge and `미설치` in the settings,
with CA removal disabled and93captured/93stored. This is a direct native
accessibility observation, not inferred from an API response. The exact CA,
all ArchScope CurrentUser Root CAs, trust record and recovery journal are absent.

The [post-consent continuation](post-consent-continuation.json) reconnects only
to the same owned PID/executable/start-time instance. It verifies the original
session is finalized and its saved tagged Chrome request/body SHA256 still
match. A fresh owned Chrome profile loads an uncached HTTP200 document after
deletion. With no CA installed, a separate metadata capture is started for
that Chrome's verified process identities; actual WinINet and browser-facing
proxy settings match the active listener. Forced exit restores all four
original settings and removes the journal in2143ms, within the unchanged15s
budget. Chrome again loads HTTP200. Owned app/Chrome processes exit.

[Final cleanup](final-cleanup.json) independently confirms zero test CAs,
absent trust record/journal, flags9/no server/PAC and no owned processes. No new
CA installation is needed. The continuation passes its own checks; the
original normal-stop timeout remains FAIL, not converted into a timed PASS.
The previous7a4b8582 four-case Chrome PASS remains separate evidence. The new
CA badge fix now has actual native proof; memory acceptance remains unresolved.

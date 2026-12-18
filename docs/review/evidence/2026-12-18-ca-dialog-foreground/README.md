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

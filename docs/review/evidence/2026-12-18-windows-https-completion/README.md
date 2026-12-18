# Chrome HTTPS / certificate-removal follow-up — 2026-12-18

Status at this checkpoint: **LOCAL_FIX_VERIFIED / OPERATOR_CLEANUP_PENDING**.
The later [cleanup confirmation](cleanup-confirmed.json) records actual deletion
after the operator approves the Windows dialog: the exact previous CA and its
trust record are absent; proxy flags9, no server/PAC and no journal are observed.
The original pending/failure checkpoint below is retained as history. A fresh
production build of `dab8ace8` is prepared for the final native retry.
The ordinary Chrome test reaches confirmed temporary CA trust and activates
the automatic Windows proxy. Its tagged200HTTPS Chrome request is not found
within the original90second operator-navigation window; finalized persisted
rows are0. This does not establish why the request was missed. Capture is FAIL.
Normal stop times out; forced exit is NOT_RUN. [Original failed receipt](initial-interactive.json)
is retained with local profile paths removed. No successful HTTPS is asserted.

Afterward, actual WinINet reads show flags9, no configured proxy server/PAC,
and no recovery journal. Exact original bypass comparison and timed recovery
were not qualified by that failed run. The app has exited, but its test CA and
trust record remain. An exact fingerprint/DER/store-checked recovery invocation
using the same production certstore backend shows the native **Root Certificate
Store** removal confirmation. That Windows decision requires the operator;
no security dialog is approved automatically.

## Verified tool correction

The normal-stop code formerly waited for the complete stop response before
observing proxy restoration. Actual Windows root-CA deletion can block that
response pending separate consent, even after the route is restored. The
verifier now observes restoration concurrently under the unchanged15second
deadline, while allowing the stop/CA-removal operation up to180seconds. It
explicitly explains the removal dialog. A failed CA removal or failed proxy
recovery still fails the case. Three new concurrency/failure regressions pass;
the complete Node suite is114/114 PASS.

Optional `--chrome-exe <installed-chrome.exe>` opens probe URLs through Chrome's
launcher so operator typing time need not consume the capture window. Chrome
must already be open. All actual PID/start identity, supported MITM/GET200,
header/timing, finalized readback and browser-confirmation checks remain.
No profile, proxy policy or certificate security prompt is overridden.

The native retry is prepared, but must wait until the previous test CA removal
is confirmed. Then run the updated verifier with a fresh output directory and
the installed Chrome path. Initial errors, retained profile and current pending
state are recorded honestly in [validation.json](validation.json). Later results
will be separate receipts. T-601 remains REVIEW; all numbered states are unchanged.

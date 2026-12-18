# HTTP capture follow-up — 2026-12-18

| Work | Result |
|---|---|
| Stream/chunk/trailer and interrupted-body handling | Five reproduced defects fixed; twelve HTTP/TLS subcases PASS |
| Production file upload/download, chunk/gzip/SSE, saved messages | Eight checks PASS on each architecture; x86 real SEC-10 bodies, amd64 metadata only |
| Actual installed Chrome HTTPS/body/readback/recovery | All four cases PASS in an owned fresh profile; existing profile settings unchanged |
| Ordinary body-rich memory | Candidate still FAILs 4.186 MiB/cycle against original 4; rejected, no speculative memory patch shipped |
| Certificate warning visibility | Operator confirms install warning appears in front; actual trust/deletion verified; amd64/x86 tests and vet PASS |
| CA-status badge after remote cleanup | Completed-mutation fix built/tested; latest Chrome/body PASS, stop timeout while native deletion consent remains pending; native absent-label recheck pending |

Detailed evidence: [transfers](../2026-12-18-http-transfer-fixes/README.md),
[Chrome](../2026-12-18-chrome-https-cause/README.md),
[memory](../2026-12-18-memory-cause-followup/README.md),
[warning visibility](../2026-12-18-ca-dialog-foreground/README.md).
[Validation checkpoint](validation.json) records checks and unchanged task counts.

Raw remains semantic reconstruction; arbitrary binary payloads are not archived
by this tier, and retained text respects the original 256 KiB default cap and
redaction policy. Actual binary transport hashes pass. The memory allocator
cause remains unresolved; bounded managed retention does not prove leak freedom.

The 76df4dca setup was interrupted by an already-running capture for a selected
non-Chrome process, so its automated Chrome cases remain NOT_RUN. Cleanup
verifies no test CA/trust record, flags9, no server/PAC/journal and no saved rows;
an ad-hoc stop response failure/recoverable state is retained without claiming
a timed-stop PASS. The operator's foreground-install observation is confirmed.

The stale badge exposed by that cleanup is fixed in 48b8cceb: authoritative CA
status is emitted only after trust mutation finishes and applied by the panel.
Fresh amd64/guarded-x86 builds, frontend state/build, 114 Node cases, amd64 app
38.756s, guarded-x86 app44.206s and app vet pass. The latest single 48b8cceb
window passes Chrome HTTPS/body capture after actual operator-approved trust.
The separate native CA deletion consent remains open; the stop control request
times out, so normal stop is FAIL and forced exit NOT_RUN. The session manifest
is finalized and the proxy/journal are independently restored/absent. The test
CA/trust record remain present until that separate operator deletion approval.
See the [latest receipt and distinction](../2026-12-18-ca-dialog-foreground/README.md).
No security dialog is approved or dismissed automatically. Batch push remains
held until cleanup and the native absent-label check. Earlier successful
Chrome/transfer receipts remain pinned to their exact production build.

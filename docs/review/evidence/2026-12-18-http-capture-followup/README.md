# HTTP capture follow-up — 2026-12-18

| Work | Result |
|---|---|
| Stream/chunk/trailer and interrupted-body handling | Five reproduced defects fixed; twelve HTTP/TLS subcases PASS |
| Production file upload/download, chunk/gzip/SSE, saved messages | Eight checks PASS on each architecture; x86 real SEC-10 bodies, amd64 metadata only |
| Actual installed Chrome HTTPS/body/readback/recovery | All four cases PASS in an owned fresh profile; existing profile settings unchanged |
| Ordinary body-rich memory | Candidate still FAILs 4.186 MiB/cycle against original 4; rejected, no speculative memory patch shipped |
| Certificate warning visibility | Operator confirms install warning appears in front; actual trust/deletion verified; amd64/x86 tests and vet PASS |
| CA-status badge after remote cleanup | Stale trusted badge reproduced and corrected with completed-mutation events; final native label recheck pending |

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
38.756s, guarded-x86 app44.206s and app vet pass. The new single 48b8cceb window
is waiting before CA installation. No active capture, test CA or proxy journal
is present. Its process list is collapsed and the CA instructions are visible.
The final runner pauses after normal stop for an actual 'absent' label check.
No security dialog is approved or dismissed automatically. Batch push remains
held until this final native check/cleanup. Earlier successful Chrome/transfer
receipts remain valid and pinned to their exact production build.

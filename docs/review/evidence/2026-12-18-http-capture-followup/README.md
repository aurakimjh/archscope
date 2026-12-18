# HTTP capture follow-up — 2026-12-18

| Work | Result |
|---|---|
| Stream/chunk/trailer and interrupted-body handling | Five reproduced defects fixed; twelve HTTP/TLS subcases PASS |
| Production file upload/download, chunk/gzip/SSE, saved messages | Eight checks PASS on each architecture; x86 real SEC-10 bodies, amd64 metadata only |
| Actual installed Chrome HTTPS/body/readback/recovery | All four cases PASS in an owned fresh profile; existing profile settings unchanged |
| Ordinary body-rich memory | Candidate still FAILs 4.186 MiB/cycle against original 4; rejected, no speculative memory patch shipped |
| Certificate warning visibility | New owned-dialog foreground presenter; amd64/x86 tests and vet PASS; actual operator observation pending |

Detailed evidence: [transfers](../2026-12-18-http-transfer-fixes/README.md),
[Chrome](../2026-12-18-chrome-https-cause/README.md),
[memory](../2026-12-18-memory-cause-followup/README.md),
[warning visibility](../2026-12-18-ca-dialog-foreground/README.md).
[Validation checkpoint](validation.json) records checks and unchanged task counts.

Raw remains semantic reconstruction; arbitrary binary payloads are not archived
by this tier, and retained text respects the original 256 KiB default cap and
redaction policy. Actual binary transport hashes pass. The memory allocator
cause remains unresolved; bounded managed retention does not prove leak freedom.

The new 76df4dca native build is waiting before CA installation, with no active
capture, no installed test CA and no proxy journal. The operator must observe
whether the security warning appears in front and personally choose consent.
No security dialog is approved or dismissed automatically. Final batch push is
held until that native check/cleanup is complete. Prior successful Chrome and
transfer receipts remain valid and are pinned to their exact production build.

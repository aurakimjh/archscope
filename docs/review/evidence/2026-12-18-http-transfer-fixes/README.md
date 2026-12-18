# HTTP chunk, stream and file transfer fixes — 2026-12-18

Real loopback HTTP/TLS regression tests reproduce five observable problems:

- Small plain-HTTP SSE events remain buffered until the origin finishes.
- `Request.Clone` copies the request trailer map before its values are read.
- The plain response path drops downstream trailers.
- A failed upstream chunk stream gets a successful downstream terminator.
- An interrupted TLS body below the size limit is labeled as complete inline text.

The proxy now flushes unknown-length/SSE responses progressively, shares the
incoming request trailer map with the outgoing transport, announces and forwards
response trailers, aborts the downstream HTTP stream after recording a copy
failure, and marks body-reader errors as incomplete prefixes. TLS certificate
verification, body opt-in, SEC-10 and the 256 KiB default cap remain enforced.

Five tests / twelve HTTP+TLS subcases pass: first-event delivery before origin
completion, chunked Unicode upload/download plus trailers, multipart binary
upload and attachment SHA256, complete large/chunked-gzip delivery despite a
bounded captured prefix, and interrupted response failure/prefix semantics.
The guarded x86 proxy/session/store/sessionfile suites also pass.
[Regression receipt](regressions.json) pins the source and exact passing names.
Original failures remain in [initial stream/chunk log](transfer-before.txt) and
[interrupted-response log](interrupted-before.txt).

The unit tests use the existing test-local verified body-policy fixture; they
do not override production dump policy or qualify native SEC-10.

## Production native transfer recheck

The new `scripts/verify-http-transfers.mjs` runs against production builds of
`7a4b8582953ba8a2e497873d567c7c839175e207`. Each architecture passes eight checks
over six actual transactions, with exactly six captured/persisted rows and zero
drops/unattributed requests. [x86 bodies](native-386.json) pass under the actual
`sec10_verified` gate. [amd64 metadata](native-amd64-metadata.json) verifies the
same full client transfers and explicit body omission; its `sec10_unavailable`
gate is retained and no body-retention PASS is claimed there.

The origin checks every uploaded byte; downloaded file bytes match SHA256.
SSE's first data event arrives before the origin is allowed to finish. Unicode
chunk payloads and trailers survive. A 340,000-byte download and an 877-byte gzip
stream both reach the client unchanged, while the x86 captured decoded text is
explicitly capped to its 256 KiB prefix. An interrupted chunk stream fails at
the client and is stored as failed/truncated. Saved request/response message
objects compare exactly to the captured canonical objects and reopen with the
selected request. Both owned apps exit. All traffic and files are synthetic
loopback fixtures; no CA installation or global proxy mutation is involved.

The capture model retains bounded decoded text and semantic HTTP messages.
Its Raw view reconstructs start lines/headers/body; original header order,
capitalization and chunk framing are not a verbatim wire archive. Binary file
transport is verified byte-for-byte, while this capture tier stores binary
size/status rather than an arbitrary original binary body. These limitations
remain explicit, rather than being reported as complete original-byte capture.

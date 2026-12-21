# T-613 Windows verification follow-up

Windows 11 Pro build 26300 ran the amd64 and 386 production desktop builds from
`76b33a6a25d6566458ee29ddf668d69ac03e2181`. The app's controller returned the
expected source and each verifier checked the executable SHA-256. The live
checks used the explicit proxy on loopback with body retention disabled.
Retained-body checks used the public offline fixture.

## Controller and session recovery

The [amd64](control-session-amd64.json) and [386](control-session-386.json)
receipts cover stale process identity, concurrent and conflicting command
replay, cancellation of an incomplete request and reuse of its request ID,
journal pagination and resync, and invalid operations during capture.
The paused request reached the origin without being recorded. Each run
persisted two rows with zero drops.

A Windows file handle without delete sharing blocked XML overwrite. The
original bytes stayed intact and staging files were cleaned up. The next save
after release reopened with the same ordered IDs, selection, Unicode comment,
and same-name cookies on distinct paths. Empty cookie collections in XML were
compared after normalizing the absent and empty representations. Full XML
preserved both fixture bodies. Compact XML preserved headers and selection and
marked both bodies as omitted. An incompatible export extension was rejected
without creating a file.

## Live exchanges

The [amd64](exchange-amd64.json) and [386](exchange-386.json) receipts recorded
102 and 103 before a 302. The next request used a chunked POST. The origin saw
its exact payload and trailer. The proxy forwarded 18 ordered 103 hints and
retained the first 16 under the existing limit. The client saw the first
response chunk before the origin was allowed to finish and verified the full
payload and trailer. Store and reopened session agreed on request IDs,
selection, and retained interim data. Both runs persisted two rows with zero
drops.

## HALOG interoperability and annotation regression

Installed HTTP Analyzer V7.6.4.508 read the byte-identical wire round trip of the
public 16-row reference matrix. It also read and re-saved ArchScope exports of
those 16 rows and seven derived fixtures. ArchScope reopened both reference
exports. The [interop receipt](halog-interop.json) includes method, URL, status,
timing and retained request and response data. The additional comparison
checked stars, comment prefixes, state, ordered headers apart from regenerated
framing, and the derived redirect location.

The previous writer appended another disclosure to all 16 reference-resaved
rows. A 4,050-byte annotation also raised a truncation warning on reimport.
The fixed writer preserves the complete user annotation and adds the disclosure
only when the entire text fits within 4,096 UTF-8 bytes. A complete existing
disclosure is preserved once. The CLI and both desktop builds checked the
4,050- and 4,096-byte fixtures, and both desktop builds repeated the export.
The codec regression covers a multi-byte boundary and a disclosure which ends
at the limit. The [annotation receipt](halog-comments.json) records the CLI
and reference-resave comparison.

## Reproduction and remaining coverage

Run the [controller and session verifier](control-session-matrix.mjs) and
[exchange verifier](exchange-matrix.mjs) separately from the repository root
with Node.js. Each takes the architecture, a pinned Windows production
executable, a fresh scratch output directory, the full source commit, and the
expected executable SHA-256, in that order. Use a build with the source
embedded through `-X main.desktopBuildCommit=<commit>`. Run one verifier at a
time. Keep the scratch output under `.tmp`.

For the reference check, use [verify-halog-codec.ps1](../../../../scripts/verify-halog-codec.ps1)
with the installed V7.6.4 executable, the fixed engine CLI and the
[public state fixture](../../../../apps/engine-native/internal/capture/halog/testdata/reference-v764-states.halog).
The codec's `TestPrivateReferenceSample` can generate the wire and projection
inputs from that fixture using `ARCHSCOPE_HALOG_SOURCE`,
`ARCHSCOPE_HALOG_ROUNDTRIP` and `ARCHSCOPE_HALOG_PROJECTION`.

The Windows test wrapper passed capture automation, store, sessionfile,
HALOG, proxy, HTTP capture parsing, and desktop packages on both architectures.
The engine CLI package also passed on amd64. The parity contract, memory
harness, and recovery harness hashes match the prior run. The
[remaining inventory](remaining.json) carries all 16 partial cases forward.
It records previously verified WinDivert reach and the still-open service
client and other-session coverage.

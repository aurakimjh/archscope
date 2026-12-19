# Imported HTTP row ownership — 2026-12-19

**Ownership-transfer candidate rejected: ordinary body-rich memory still FAILs.**
The production page/workspace/test source is restored exactly to5c0659e2.
Historical failures and the earlier rejected container-copy candidate remain.

The current import path creates a mutable renderer transaction graph, then
`structuredClone`s it for immutable workspace history. The view keeps the
first graph. This is directly observable duplicate ownership, not attribution
of the remaining native allocator commitment. The earlier manual container
copy still duplicated these graphs and failed its ordinary native screen.

The new import-only opt-in transfers the freshly sanitized backend-certified
table to history. Deep freezing prevents later edits; the current view uses
that same canonical table. Notes remain independent overlays. Other callers
still receive the original defensive copy and retain mutable input rows.
Missing/invalid fingerprints do not activate transfer. Exact repeated imports
still share certified rows while preserving separate cards and provenance;
distinct imports retain all eighty history entries and complete bodies.

Frontend state regressions cover both ownership paths, nested immutability,
unchanged request/response bodies, separate repeated-import provenance,
108 imports/eighty retained cards, eviction and Clear. Production build passes.
The isolated Node [copy](allocation-copy.json) and [transfer](allocation-transfer.json)
diagnostics use the same128-row body-rich projection and thirty samples each.
Median registration allocation changes from1697.227KiB to1491.813KiB and time
from5.991ms to2.638ms. Explicit GC is confined to these Node diagnostics; this
is not a Windows memory acceptance result or proof of a native allocator cause.

[Protocol](memory-protocol.json) is declared before the native runs and binds
the exact production source commit and both binary hashes. The original
ordinary harness, fixtures, four-case order,36cycles/108opens,28warmup/8measured,
eighty-entry history,3-second post-open/15-second post-cycle idle and all four
resource budgets are preserved. Runs are sequential, without another owned
validation GUI, forced GC, trim, debugging or a dump/security-policy change.
Independent readback recomputes all original gates and checks fixture digests,
selected IDs and stable measured process identities. No failing sample is
discarded, no window extended and no threshold rounded or relaxed.

## Native results so far

| Case | Original-gate verdict | Tree slope MiB/cycle | Tree delta MiB |
|---|---|---:|---:|
| Unique amd64 | PASS | 1.317 | 34.355 |
| Body-rich amd64 | FAIL | 4.594 | 11.582 |
| Unique386 | NOT_RUN: candidate rejected | — | — |
| Body-rich386 | NOT_RUN: candidate rejected | — | — |

The first case completes36cycles/108distinct files in946.074seconds and
independent readback reproduces every original resource gate, fixture digest,
selection check and stable measured process identity. Its exact full receipt
is [preserved](memory-unique-amd64.json) alongside the
[independent calculation](memory-readback-unique-amd64.json).
After measurement, native accessibility shows512/512rows, the first request's
Raw view and exact final synthetic note. The star control is present, but its
checked value is not exposed by the text observation, so that value is not
claimed. [Native observation](native-ui-observations.json) separates this scope.
Exact root start/executable are rechecked before terminating only that owned
app; its WebView children exit before the next workload. No test CA is present.

The second case completes all36cycles/108opens in954.772seconds. Stable
identities, unchanged files and functional checks pass, but the original tree
slope remains above4MiB/cycle. Other original gates pass. Independent
[readback](memory-readback-body-rich-amd64.json) reproduces the
[failed receipt](memory-body-rich-amd64.json) without rounding or exclusions.
Renderer-private slope is4.760MiB/cycle; app/browser/GPU/utility trends do not
explain it. This is process attribution, not identification of a native
allocator. Native Raw shows128/128rows and both final107-0body markers; the
checked star and exact final note are confirmed after measurement. Owned
root start/executable are checked again and the app is terminated with no CA.

Eliminating the duplicate graph reduces isolated registration cost but does
not qualify the native growth fix. The exact [candidate patch](rejected-ownership.patch)
is evidence only. The remaining x86 runs are not performed for this rejected
candidate. The original protocol and all eight measured failure points remain
intact; a new cause-directed experiment must have separate receipts.

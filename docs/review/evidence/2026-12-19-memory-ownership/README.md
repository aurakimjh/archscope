# Imported HTTP row ownership — 2026-12-19

Native revalidation is in progress. The first unique-amd64 case passes;
body-rich requalification is pending. Historical body-rich failures and the
rejected container-copy candidate remain.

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
| Body-rich amd64 | PENDING | — | — |
| Unique386 | PENDING | — | — |
| Body-rich386 | PENDING | — | — |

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

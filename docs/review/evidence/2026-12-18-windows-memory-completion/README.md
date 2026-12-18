# Windows body-rich memory continuation — 2026-12-18

Production binaries embed baseline `c5c2ba6c`. No memory representation,
workspace capacity, input generator, thresholds, forced GC or trim was changed.
These synthetic offline body imports are separate from live SEC-10 body capture.

## amd64 observed run

The original 36 cycles / 108 opens, 28 warmup / 8 measured, 128 rows per file,
3-second post-open and 15-second post-cycle idle protocol completes in the
ordinary production app. All backend open/selection checks, input-file digests
and measured process identities pass. The actual native window shows 128/128
rows, first-row selection and the final synthetic request/response markers.
Exact 80-card counting and star/note UI checks were not performed.

| Metric | Observed | Original budget | Verdict |
|---|---:|---:|---|
| Owned-tree private delta | 41.524 MiB | 64 MiB | PASS |
| Owned-tree private median pairwise slope | 4.214 MiB/cycle | 4 MiB/cycle | FAIL |
| Renderer-private slope (diagnostic) | 5.325 MiB/cycle | No separate renderer budget | Attribution only |
| App-private / handles / threads | Within original budgets | Unchanged | PASS |

The result remains **FAIL / GROWTH_REQUIRES_DIAGNOSIS**. An independent median
and pairwise-slope implementation reproduces every original assessment metric.
Role-private commitment does not identify a native, DOM, GPU or JS allocator.

This first run has explicit interaction limits. Other native validation ran
during warmup. The operator selected CA setup in this memory window instead of
the separate HTTPS test window; its permission dialog remained pending during
the final measured interval. No additional native workload was started in
cycles 29–36, but this is not a pristine unattended requalification. The failed
receipt is preserved instead of used to close the memory gate or justify a fix.
The historical ordinary body-rich FAILs (4.801/8.764 MiB/cycle) stay unchanged.

After recording the receipt and reading the actual native window, cleanup
checks exact executable and process start identity. The pending certificate's
fingerprint is absent from the trust store and no CA record exists before
terminating only that owned app; the aborted CA remains absent afterward.
The first HTTPS attempt is separately cancelled before capture, with all
three cases NOT_RUN and no proxy mutation. It will be retried as a sole test
window after memory execution to avoid ambiguity.

## 386 ordinary run

The guarded production x86 app runs the full 36 cycles / 108 opens separately,
after the amd64 app is stopped. No operator input or other owned native workload
occurs during this run. It completes all original functional checks, verifies
unchanged files and stable measured process identities, and still reports FAIL:
tree delta 4.406 MiB is within 64 MiB, but the original median pairwise slope
is **4.043 MiB/cycle**, above the unchanged 4 MiB limit. Renderer-private slope
is 4.107 MiB/cycle. App-private, handle and thread limits all pass.

After the receipt is written, native Windows input opens the selected request's
notes. The checked star and exact `메모리 재열기 synthetic note body-rich 107`
survive, alongside 128/128 rows and both final synthetic body markers. Workspace
accessibility exposes 34 distinct recent source files (74–107); attempted list
scrolling does not establish an exact native count of all 80 retained cards.
That count remains unqualified. The exact owned executable/start identity is
verified, then the app closes normally before another native workload starts.

An independent implementation reproduces every assessment metric in
[analysis-386.json](analysis-386.json); the original sanitized runner output is
[body-rich-386.json](body-rich-386.json). A result just above the limit stays FAIL;
no rounding, window adjustment or exclusion changes its verdict.

Further Windows numeric diagnosis is recorded separately.
T-613 remains PENDING. [Raw sanitized receipt](body-rich-amd64.json) and
[independent analysis and limitations](analysis-amd64.json) retain exact data.
Private descriptors, identities, profiles, inputs and controller tokens stay
in scratch storage.

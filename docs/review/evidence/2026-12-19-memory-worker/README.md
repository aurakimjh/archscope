# Owned JSON parser lifetime — 2026-12-19

Candidate `6451990a`; original ordinary memory qualification is pending.
No earlier candidate PASS is reused to qualify this source.

The [preceding combined candidate](../2026-12-19-memory-combined/README.md)
passes three original cases but fails body-rich guarded 386 at 6.914551
MiB/cycle against 4. Its complete failed receipt and independent readback
remain unchanged, and the candidate is reverted. Native bodies and annotations
remain correct; tree growth still requires diagnosis.

The new candidate retains economical Windows ASCII JSON representation and
explicit shared ownership of fresh immutable imported rows, then scopes large
reply decoding/parsing to one owned Worker. The full ArrayBuffer transfers to
the worker, standard TextDecoder/JSON.parse process all bytes, and structured
cloning returns the full JSON values. The worker closes and the caller
terminates it on every result/error. No native full-input JSON string is
deliberately retained with the current view or history. This is an ownership
intervention, not symbolic proof of the remaining C++ retaining owner.

Replies up to 64 KiB use the same complete standard parser in the main realm
to keep small status calls inexpensive. This is an execution-path threshold,
not a body/file/row limit. Both paths preserve Unicode, negative zero, opaque
fields and all values. There is no new data cap, body sampling, forced GC,
memory-pressure signal, heap tuning, trim, debugger or ordinary-run provider.
Full eighty-entry history, sources, selected IDs and annotations stay intact.

An exact-SHA-pinned Vite integration changes only successful JSON consumption
in Wails 3.1.0. Request encoding/chunking, non-JSON replies, cancellation and
error-response handling remain upstream. Installed dependency files are not
edited. Builds require both the transform and emitted same-origin worker.
The worker has no imports, fetches or UI access. The existing CSP/security
policy and WebView2 filters are unchanged. The [Vite worker mechanism](https://vite.dev/guide/features.html#web-workers)
provides the production worker asset.

Eight tests pass: actual worker large-body/Unicode/opaque/numeric equivalence,
complete chunked input/BOM/malformed UTF-8, parse failures, consumed/locked/
failed streams, worker/transport/protocol/clone cleanup, small replies,
byte-threshold equivalence and pinned build guards. State regressions and
production build pass. Separate two-cycle/six-open native pilots on amd64
and guarded 386 verify both complete final synthetic bodies, selected first
row, visually checked star and exact Korean note. Those pilots use the
preceding all-worker prototype `0fa88687`, establish worker interoperability
only, and do not qualify this candidate's memory gate. Their old binaries are
preserved separately. The small-reply refinement is covered by the new tests;
ordinary qualification below uses new immutable `6451990a` binaries.

The predeclared four-case order starts with the failed body-rich guarded 386
condition, followed by unique guarded 386, body-rich amd64 and unique amd64.
Every original 36-cycle/108-file, 28-warmup/8-measured, 3-import/cycle,
128-body-rich/512-unique-row, 80-history, 3-second/open, 15-second/cycle and
memory/handle/thread budget remains. Runs are sequential on fresh profiles.
Stop on the first original-gate failure and retain its raw result. A finite
PASS does not imply universal leak freedom or full Stand-alone parity closure.

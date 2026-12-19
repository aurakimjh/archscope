# Durable native Builder drag investigation — 2026-12-19

Baseline `f3648ed5`, unchanged product source `2fbe8eee`. Existing criteria,
workloads and all historical PASS/FAIL/INCONCLUSIVE evidence remain unchanged.

The [reported physical attempt](previous-attempt.json) cannot be recovered:
its app had exited before inspection and the old observer kept its trace only
in DOM memory. This is a diagnostic evidence gap, not a product drop verdict.

[Native persistence verification](persistence-verification.json) now proves
that a new app/process using the same owned isolated profile reads the exact
previous event and draft record after native window Close. The automatic drag
again records start/enter/end but no over/drop; explicit Copy separately records
load start/completion and exact fixture0 POST/header/full-Korean-body agreement
(30UTF8 bytes). Copy is a control, not a replacement for drag acceptance.

The temporary observer stores event counters, critical records, handler/load
phases and fixture-body equality. Frequent over events do not evict the start,
drop or load records. History is bounded to4runs/64critical records per run.
It stores no request payload or raw body. Tests also verify malformed storage
and preservation of the previous run when a fresh one starts.

The [observer patch](observer.patch) and [helper source](harness/t613DurableTrace.ts)
are test-only. All observer code/title changes were removed from the product;
restored state/build/parity-contract checks pass. There is no synthesized input,
implicit copy/send, CA/proxy/security change, or relaxed drag condition.

The sole fresh manual window is titled **ArchScope T613 durable drag**, with
the original12 rows, initially closed file tools and no automatic copy/send.
The physical drop comparison is pending. Its record will remain in that owned
profile even if its window closes. Full native drag/T-613 acceptance remains open.

The archived helpers use C:/workspace/archscope and private synthetic inputs;
do not rerun them into existing evidence paths. `run-native.mjs` reuses only a
case-owned profile and keeps each run's controller/ownership record separate.
Controller open is setup only. UI input/readback uses the Windows computer-use
API. Tokens, raw process identities and private profiles are not published.


[Validation](validation.json), [remaining inventory](remaining.json),
[pending manual state](manual-pending.json), [cleanup](cleanup.json),
[audit](verification.json) and [artifact hashes](artifact-sha256.json) bind this
handoff. All21 recorded identities from the old ended case and two completed
persistence runs are absent. One exact seven-process durable manual window is
retained. Test CurrentUser Root CAs are zero; actual trust/proxy records are
absent. No new product behavior fix or completed physical-drop PASS is claimed.

The task commits remain local until the final physical verification is read;
push is deferred to that final step. If the manual window has closed, run the
same owned profile once with `run-native.mjs manual run-02 resume` and inspect
the prior run. Do not treat the fresh run's default empty draft as the old
result or overwrite the old history with a new control action first.

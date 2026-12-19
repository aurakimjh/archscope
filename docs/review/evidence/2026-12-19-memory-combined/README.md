# Combined response width and imported-row ownership — 2026-12-19

**Rejected after the final body-rich guarded 386 screen FAILs.** The three
PASS results belong only to source `ce47e1f6`, not a complete qualified fix.

New candidate source `ce47e1f6`; ordinary qualification is pending. Earlier
PASS/FAIL receipts remain bound to their exact original builds and are not
reused to qualify this source.

The [PDB-free prefix and allocation intervention](../2026-12-19-memory-ascii-json/README.md)
shows large response-native UTF-16 storage and roughly halves sampled reply
allocation size using economical ASCII JSON representation. That candidate
passes both ordinary body-rich architectures but fails unique amd64 at
12.442383 MiB/cycle and 72.0625 MiB delta. Qualification stops and the product
candidate is reverted. The original failed receipt and independent readback
are preserved; its remaining unique 386 case is NOT_RUN.

The new candidate combines that unchanged Windows representation middleware
with explicit single ownership for freshly imported, backend-fingerprinted
transaction rows. History freezes/adopts the table and the current view uses
that same table, avoiding the extra structuredClone graph. Other callers keep
their existing defensive copy. Fingerprint validation, complete bodies,
annotations, source/provenance, selected IDs and all eighty history entries
remain. There is no new cap, sampled body, forced collection, heap tuning,
idle extension, native debugger or provider in ordinary production runs.

State regressions cover nested immutability, complete request/response bodies,
108 distinct imports/eighty retained entries, the same oldest-entry eviction,
Clear, repeated-import sharing with separate sources and the fingerprint gate.
The frontend state suite and production build pass. The unchanged JSON
representation tests pass on amd64; guarded 386 and final checks are recorded
separately. Earlier row-transfer-only body-rich failure remains intact too.

The next predeclared four-case protocol starts with the failed 512-row unique
amd64 condition, then body-rich amd64, unique guarded 386 and body-rich guarded
386. Every case retains the original 36 cycles, 108 distinct files, 28 warmup
and 8 measured cycles, 3 imports/cycle, 3 seconds/open, 15 seconds/cycle,
80-entry retention and every original memory/handle/thread budget. Runs are
sequential with fresh isolated native app profiles. Stop qualification on the
first original-gate failure; preserve all raw verdicts and recompute them
independently. Finite memory PASS does not close full Stand-alone parity.

## Original ordinary outcomes

| Case | Verdict | Tree slope MiB/cycle | Tree delta MiB |
|---|---|---:|---:|
| Unique amd64 | PASS | 3.671875 | 23.191406 |
| Body-rich amd64 | PASS | 3.369531 | 17.570313 |
| Unique guarded 386 | PASS | 2.603516 | -8.246094 |
| Body-rich guarded 386 | FAIL | 6.914551 | 36.210938 |

All four complete 36 cycles/108 imports and every original input/timing/history
condition. Independent readback reproduces each original resource verdict.
The final case exceeds the original 4 MiB/cycle tree slope; its tree delta,
Go-app private memory, handles, threads, measured identities and functional/
fixture checks pass. Native readback after measurement confirms the complete
final body-rich request/response bodies, selected first row, visually checked
star and exact Korean note on both architectures, and 512/512 rows with
omitted-body status/annotations on both unique cases. No full native history
count is claimed from truncated accessibility; source/state retention remains
eighty entries. Exact root identity is verified before stopping each test;
owned descendants and test CurrentUser Root CAs count zero, and actual user
trust/proxy recovery records are absent. Each original receipt is preserved.

The combined product candidate is reverted. Native input-buffer lifetime and
renderer graph allocation still require a further cause-specific fix; no
threshold, timing, history or original result is changed to accept this build.

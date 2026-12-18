# Actual Windows renderer numeric diagnosis — 2026-12-18

An owned production+t581e2e amd64 app completes **36 cycles / 108 opens** of
the original body-rich fixture, with 28 warmup / 8 measured cycles. Every file
digest and selected ID is checked; the owned app is stopped afterward. Exact
root executable/start identity, loopback listener ownership, embedded page,
build commit and one renderer are verified. Measured process ordinals stay
stable. WebView2 renderer file version is **159.0.4402.55**.

This is **instrumented diagnosis, nativeAcceptance=false**. It uses no forced
GC, trim, heap snapshot or script evaluation. The existing numeric probe only
permits Runtime heap usage, DOM counters and Performance metrics. The latter
returns no usable metric values here and stays null. Original ordinary amd64
and x86 FAILs are unchanged; this diagnostic is not a replacement PASS.

| Measured cycles29–36 | Observed trend/range |
|---|---|
| Renderer-private median pairwise slope | +1.938 MiB/cycle |
| Owned-tree private slope | +1.705 MiB/cycle |
| V8 used-heap slope | -0.210 MiB/cycle |
| DOM nodes | 4499–21992, returning to4499 at cycle36 |
| JS listeners | 573–4174, returning to573 at cycle36 |

These are different, non-additive accounting domains. Reclamation is observed;
flat/falling JS or DOM counters do not explain all private commitment or prove
that every native allocation is released. No allocator cause or speculative
product memory patch is claimed. [Numeric capture](numeric-capture.json) and
[independent analysis](analysis.json) retain all points, optional values and spans.

## Native heap trace attempt and interpretation limits

The exact descriptor-owned renderer is verified again before attaching a
256MiB-bounded, uniquely named xperf heap session. It starts after warmup and
stops at completed cycle35, before process exit. Start/stop succeed, producing
a **4MiB private ETL** whose digest and UTC boundaries are retained. No registry
heap flags, global kernel trace or process dump is enabled; raw ETL/stacks are
not published. The initial attempt encounters ERROR_ALREADY_EXISTS while an
owned tiny allocation-control probe is active. That probe stops, and a fresh
sequential trace succeeds; the initial failure is preserved.

The heap analyzer returns no usable allocation rows. Allocation bytes are
**unknown**, not zero. The small Win32 allocation-control attempt also does not
establish usable allocation coverage. Successful logger startup and collection
therefore do not qualify stack attribution or locate the growth.

Microsoft's documented existing-process workflow also uses elevated BASE
kernel metadata collection; that broader workflow was not performed here.
See [Microsoft heap data capture](https://learn.microsoft.com/en-us/windows-hardware/test/wpt/enabling-heap-data-capture).
Complete allocator/commit attribution remains open for an appropriately prepared
environment. No source limit or memory threshold was changed to force closure.

Two zero-cycle harness attempts are retained in the analysis: launching with
WindowsHide prevented the strict visible-window ownership guard from passing.
The final runner uses a visible owned native window and the original10second
startup settling interval. Every original ownership check remains required.

Reproduce with fresh private directories:

```powershell
node scripts/diagnose-windows-import-memory.mjs --exe <production-t581e2e-exe> --commit <exact-build-commit> --out <new-import-dir>
# In a second terminal while that diagnostic is running:
pwsh -NoProfile -File scripts/trace-windows-import-heap.ps1 -ImportDirectory <new-import-dir> -ExpectedExecutable <same-exe> -ExpectedBuildCommit <same-commit> -TraceDirectory <new-private-trace-dir>
```

The tracer waits for cycle28 and stops at35, checks identities throughout,
stops only its own uniquely named logger, and saves private recovery metadata.
Do not overlap another heap logger. Library/fixture regressions pass15cases;
the complete final native diagnostic and tracing lifecycle execute successfully,
with the decoding limitation above. T-613 remains PENDING; original acceptance
states and the historical ordinary failures are preserved.

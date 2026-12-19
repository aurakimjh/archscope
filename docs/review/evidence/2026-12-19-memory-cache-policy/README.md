# Internal RPC response cache policy — 2026-12-19

Native body-rich revalidation is pending. No cache/allocator cause or new
ordinary memory PASS is claimed at this checkpoint.

The [ownership-transfer experiment](../2026-12-19-memory-ownership/README.md)
still fails4.594MiB/cycle. Its production frontend changes are reverted.
In that ordinary run, renderer-private slope is4.760MiB/cycle, while the
app/browser/GPU/utility trends remain small. Removing the duplicate history
graph is therefore insufficient to qualify the original growth gate.

The pinned Wails3.1.0 HTTP binding handler returns dynamic JSON without a
cache directive. Its separate oversized-event endpoint already uses no-store.
The new application asset middleware sets `Cache-Control: no-store` only for
`/wails/runtime`, before forwarding to the existing handler. Binding requests,
response bodies/statuses, origin guards, workspace storage and static asset
caching remain unchanged. Large-body success/error forwarding and static
cache-policy regressions pass. Full app suites pass on amd64(48.690s) and
guarded386(46.792s); amd64 app vet passes. Native qualification follows.

## Short paired diagnostic, not acceptance

Both fresh ordinary amd64 diagnostic apps use the restored frontend, identical
first42body-rich files, three opens/cycle and3-second post-open settling.
The private candidate uses a Go source overlay to add only this response header;
build labels distinguish the binaries. Each run has14cycles,6warmup and1-second
post-cycle idle. History is not saturated. Both explicitly declare
`nativeAcceptance=false`, and `passed=false`; the original36-cycle acceptance
harness is not modified. No debug instrumentation, forced GC, trim, CA or proxy
mutation is part of these diagnostics. Owned roots are verified and stopped
sequentially.

| Diagnostic | Tree slope MiB/cycle | Final tree private MiB |
|---|---:|---:|
| Default binding response | 11.293 | 535.070 |
| No-store binding response | 6.660 | 517.813 |

[Default receipt](diagnostic-default.json) and
[no-store receipt](diagnostic-no-store.json) preserve every point. The short
window includes growing history and natural reclamation; this comparison does
not establish a cache leak, a native allocator, or a qualified fix. It motivates
testing the minimal response-policy change against the original full body-rich
protocol on both architectures. Historical unique-file PASS receipts and
body-rich FAIL receipts remain separate and are not relabelled for this build.

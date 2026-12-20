# Executed diagnostic variants

Base product source2fbe8eee / task baselinee948fd86. All patches are temporary
observation only and were removed before restoring ordinary product artifacts.
No native UI actions use CDP, DOM event injection or extra Windows input APIs.

- observer.patch + t613DurableTrace.ts: root pointer/local-storage control85e4e854.
- native-observer.patch + t613NativeTrace.initial.ts + t613_native_trace.go:
  native append/sync control180c9438. Its nominal writes all passed; the final
  variant corrects display counting/error retention after a refused write.
- final-observer.patch + t613NativeTrace.ts + t613_native_trace.go:
  final native writer359e6dd1, built with production,t613_trace.

Each TS helper is copied to frontend/src/state/t613DurableTrace.ts only while
building its variant. The Go receiver is diagnostic-tag-only. build.ps1 embeds
the explicit diagnostic label; actual immutable hashes are in the receipts.
The fixed task paths require an isolated owned checkout/profile. Do not rerun
into existing evidence paths. run-native*.mjs supplies separate descriptors and
guards each exact executable/start identity before its owner stops it.

Node reducer tests cover malformed storage, run/record bounds, restart and
pinned summaries under focus overflow. Standalone Go tests use a stub receiver
and temporary directories, checking real append/sync byte results, root/record
refusal and bounds. They are not synthetic native input or completed-drop proof.
snapshot.ps1 and cleanup-check.ps1 operate only on exact owned paths/identities.
validate.ps1 restores and checks the ordinary product frontend after all probes
are removed. read-build.mjs is authenticated local metadata readback only.

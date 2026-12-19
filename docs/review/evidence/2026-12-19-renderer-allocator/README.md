# Owned renderer allocator diagnosis — 2026-12-19

Native execution is pending. Both full ordinary candidate failures remain
FAIL; product memory representation and cache policy are restored to5c0659e2.

The numeric-only probe remains restricted to its original three methods.
A separate opt-in allocator probe adds fixed, bounded memory-infra tracing
only in a descriptor-owned t581e2e diagnostic browser. Executable/root start,
loopback listener, one embedded page and the exact renderer start identity
are checked. Only that renderer's matching requested dump GUIDs are used.
Non-numeric methods, evaluation, heap snapshots and forced GC are refused.
The trace uses a16MiBbuffer, no system tracing or stack sampling, and no
automatic dump triggers. All traces stop before the owned app is stopped.

The [official protocol](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json)
describes deterministic dumps as forcing collection. This probe explicitly
sets `deterministic:false`; allocator counters are not process-memory bytes.
Only byte-valued scalars are retained, hexadecimal addresses in allocator
names are removed, and other PIDs/unknown attributes are excluded. Overlapping
allocator hierarchy nodes must not be summed as separate memory. Missing or
refused dumps remain UNKNOWN, never zero-allocation evidence.

The driver retains36cycles/108body-rich files and80history but allows an
explicit shorter diagnostic idle. These runs always have nativeAcceptance=false
and never replace the original ordinary15-second-idle gate. Two allocator
samples are requested after cycles28and36; exact fixtures/selection still match.
Fourteen focused ownership/transport/numeric regressions pass.

```powershell
node scripts/diagnose-windows-import-memory.mjs --exe <owned-production-t581e2e-exe> --commit <exact-build-commit> --allocator-dumps --post-cycle-idle-ms 1000 --out <fresh-private-directory>
```

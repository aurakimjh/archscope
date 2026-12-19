# Owned native allocation sampling — 2026-12-19

Native provider availability is confirmed. Function symbolization remains
blocked. No ordinary memory PASS or complete allocation coverage is claimed.

A separate opt-in connection uses only Memory.startSampling with a fixed
131072-byte randomized interval, Memory.getSamplingProfile and
Memory.stopSampling. The [official Memory protocol](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Memory.pdl)
describes native allocation sampling separately from collection and pressure
commands. The original numeric-only and allocator-counter clients are unchanged.

The driver requires --native-sampling with --allocator-dumps --allocator-smoke,
restricting this to a two-cycle diagnostic. Executable/root start, loopback
listener, single page and exact renderer start are verified before connection
and after profile collection. Requests have fixed parameters and timeouts;
responses are bounded to 8 MiB. Sampling stops before app termination.

Raw stack/module metadata stays in a private scratch JSON. Public output has
availability, numeric counts/sizes and a private-file hash. Empty, refused,
invalid or stackless results remain UNKNOWN. Present samples do not establish
coverage of the growing buffer allocator. No module addresses, process IDs or
payloads are published. No collection or trimming is requested.

Four new projection/UNKNOWN/transport/endpoint regressions and five existing
allocator regressions pass. This separate diagnostic does not change the
ongoing ordinary production screen or its original criteria.

## Native result and current limitation

The [baseline profile summary](native-baseline-summary.json) records 37 samples;
the [bounded candidate summary](native-bounded-summary.json) records 42. Both
two-cycle/six-open diagnostics complete, retain source fixtures, revalidate the
same owned renderer after profiling, stop sampling without error and terminate
the owned app. Neither run qualifies an ordinary memory gate.

Each has six samples whose requested sizes round to the six 1,474,560-byte
allocator maps. All 32 frames map to known executable modules. The normalized
module-ID/relative-offset site fingerprint is identical across those samples
and builds. Public records retain only numeric data and a fingerprint; native
addresses and raw stack/module data remain private. This identifies a sampled
allocation site but does not prove the retaining owner or complete coverage.

Windows supplies addresses here rather than function names. The observed
image's canonical PDB identity matches the profile, but the exact
WebView2 159.0.4402.55 msedge.dll.pdb cannot be retrieved from the checked
Microsoft public symbol URLs. Uncompressed GET/HEAD, compressed and pointer
lookups return 404. A control ntdll request returns a valid PDB header with
HTTP 206. Checked local caches/workspace contain no matching file.
[Lookup evidence](symbol-availability.json). This establishes current
unavailability at those locations, not unavailability from private servers or
future publication. Microsoft's [symbol-server documentation](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/microsoft-public-symbols)
describes the public service used for the checks.

The latest [unchanged ordinary screen](../2026-12-19-memory-bounded-json/README.md)
still FAILs at 4.748861 MiB/cycle against 4. All candidate product changes are
removed; current product source is restored to 5c0659e2. Restored frontend
state/build checks and all 20 numeric/allocator/native-probe tests pass.
T-613 remains PENDING. Matched symbols are needed before assigning a reliable
function-level cause; no speculative performance change is shipped.

`sourceCommit` identifies the diagnostic driver checkout; `buildCommit` and
`binarySha256` identify the immutable measured app. These are separately
recorded and may differ. Public lookup evidence includes only the necessary
module basename/PDB identity; address-bearing module tables remain private.

[Final verification](verification.json) records source restoration and checks.
[Final cleanup](final-cleanup.json) confirms zero owned memory-test app/WebView
processes, zero ArchScope CurrentUser Root CAs and absent trust/recovery records.

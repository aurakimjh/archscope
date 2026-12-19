# Owned native allocation sampling — 2026-12-19

Native provider availability is pending. No ordinary memory PASS, complete
allocation coverage or symbolization is claimed.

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

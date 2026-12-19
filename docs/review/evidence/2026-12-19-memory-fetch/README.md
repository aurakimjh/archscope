# Complete file-import HTTP response ownership — 2026-12-19

Candidate `55b607a8`; original ordinary memory qualification is pending.
No PASS from a different source or pilot is reused.

The preceding [parser-only worker](../2026-12-19-memory-worker/README.md)
passes three cases but fails unique amd64 at 7.380534 MiB/cycle against 4.
Every original report and native functional/cleanup receipt is preserved;
that product integration is reverted. Parsing in a disposable realm alone
does not establish the lifetime of the main realm's fetch/Response storage.

This candidate scopes file-import fetch, Response and complete standard JSON
parsing to the same owned Worker. Only complete values return by structured
clone; the Worker closes and is terminated on result/error. Main-realm
Response objects, native decoded full-input strings and raw bytes are not
passed back. This is a lifetime intervention, not symbolic identification
of the exact C++ retaining owner. PDBs are not required for these experiments.

An exact-SHA-pinned build transform routes only the exact OpenCaptureFile
binding. Installed Wails files are unchanged. The full HTTP body, UTF-8
request chunking, headers and response/error semantics are kept verbatim
from Wails 3.1.0 and checked at build time. The remaining runtime default path,
custom transports and upstream cancellation protocol stay unchanged. Worker
errors reconstruct the appropriate class and complete cause in the caller.

The backend reply representation and page/workspace row ownership are the
baseline. Full bodies, annotations, sources, unknown metadata, selected IDs
and eighty-entry history remain. No data cap, body sampling, forced GC,
trim, heap tuning, debugger or ordinary-run provider is added. The emitted
same-origin Worker uses existing CSP and WebView2 filters without changes.

Eight actual Node Worker/HTTP tests cover complete 900 KiB request and response
bodies, Unicode/emoji/surrogates/NUL/opaque/numeric values, original headers,
complete UTF-8 request chunk reassembly, typed backend errors and causes,
non-JSON responses, chunk/HTTP/network errors, response chunking/BOM/malformed
UTF-8 and lifecycle/build guards. State tests and production build pass.
Native two-cycle/six-open pilots on both architectures confirm complete final
bodies, selected first rows, visually checked stars and exact Korean notes
without changing security policies. The pilots use `601db8a1`, before a
stricter build-only binding guard; their binaries are preserved separately.
They prove interoperability only, not memory acceptance. Qualification uses
new immutable `55b607a8` production binaries.

The [predeclared protocol](memory-protocol.json) starts with failed unique
amd64, then body-rich amd64, unique guarded 386 and body-rich guarded 386.
Every original 36-cycle/108-file, 28-warmup/8-measured, 3-import/cycle,
128-body-rich/512-unique-row, 80-history, 3-second/open, 15-second/cycle and
memory/handle/thread budget remains. Runs are sequential on fresh profiles,
stopping at the first original-gate failure while retaining its full receipt.
A finite PASS does not close full Stand-alone parity or universal leak freedom.

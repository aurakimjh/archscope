# Actual V7.6.4 HALOG interoperability — 2026-12-18

The installed HTTP Analyzer **7.6.4.508** reference COM server successfully
reads and writes the current ArchScope codec's synthetic files. Its registered
32-bit local-server executable digest is checked against the selected installed
binary. No capture is started, and no private/user traffic sample is used.

The public genuine2201byte reference fixture supplies one POST with UTF-8
Korean bodies. The actual current Go decoder/encoder preserves its exact bytes
and generates the projection used by the reference comparison. The reference
reads that original wire result and agrees on method, URL/status, duration,
process labels and retained request/response text. Seven derived cases include
body sizes14/245/500/72000, failed, pending and redirect records. Six are complete;
the pending record remains incomplete. Reference NativeLog=6 save followed by
ArchScope reimport preserves the checked fields for all7+1rows.

## Harness correction

The first invocation fails its initial count check because releasing the last
COM wrapper also terminates the otherwise headless local server. Reactivation
therefore starts an empty server. A native IUnknown lifetime lease now keeps
that server alive while the script obtains fresh wrappers to avoid V7's cached
ILogEntry objects. The lease is always released in cleanup. Two500ms guesses
are replaced by bounded30second count readiness; all original deep comparisons
remain. The final end-to-end run passes and no reference process remains.
Initial failure/source binding and final metadata are in
[validation.json](validation.json) and [interop.json](interop.json).

Reproduce using the documented public fixture with a fresh private directory:

1. Run the opt-in `TestPrivateReferenceSample` with `ARCHSCOPE_HALOG_SOURCE`
   pointing to `internal/capture/halog/testdata/reference-v764.halog`, and fresh
   `ARCHSCOPE_HALOG_ROUNDTRIP` / `ARCHSCOPE_HALOG_PROJECTION` outputs.
2. Build the current engine CLI and invoke `scripts/verify-halog-codec.ps1`
   with that executable, the installed7.6.4 reference executable, the same
   source/wire/projection paths and a fresh `.tmp` output directory.

This run does not requalify the separate675-entry private sample, all legacy
fields, service/transparent reach or vendor early-bound clients against
ArchScope's own COM server. Existing T-608 DONE and T-611 REVIEW states are
unchanged; no independent acceptance or new version compatibility is inferred.

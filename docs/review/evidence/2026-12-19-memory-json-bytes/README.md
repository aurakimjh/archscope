# Accounted byte-buffer JSON consumption — 2026-12-19

Native qualification pending. Original criteria and historical failures remain unchanged.

Saturated allocator diagnosis locates one 1,474,560-byte native buffer per completed import, including beyond the 80-card history. Whole reply cloning fails the original screen, so it and the idle-loading UI candidate are removed. The page/workspace/backend return to5c0659e2.

This production build integration changes only successful JSON response consumption in pinned Wails3.1.0: read the complete ArrayBuffer, decode with standard UTF-8 TextDecoder, then JSON.parse. Error handling, transport, cancellation, bindings, complete body values, unknown metadata, selection/annotations and history are unchanged. No truncation, normalization, forced GC or trim is added. The dependency file is never edited. Its exact SHA256 and unique replacement site are checked; a missing or changed patch fails the build. Dev-server transport is unchanged.

Chromium's [FetchDataLoader](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/core/fetch/fetch_data_loader.cc) uses a native StringBuilder for text/JSON; the ArrayBuffer loader clears its intermediate SharedBuffer on completion. This is upstream source context rather than a version-matched ownership stack. The ordinary memory screen and separate numeric allocator diagnosis must test the hypothesis.

Four focused regressions compare complete900KiB bodies, Unicode/emoji/NUL, BOM, negative zero, opaque metadata, one-byte stream chunks splitting UTF-8 sequences, malformed UTF-8 replacement, JSON/stream errors and already-consumed bodies against Response.json. Transform scope/hash/missing-bundle guards pass. Existing state regressions and production build pass. The fixed protocol declares sequential amd64 then386 with the original36/28/8cycle,80history,128rows,3s/open,15s/cycle,4MiB/cycle slope and all original gates.

## Diagnostic scope and ordinary status

The [byte-only two-cycle diagnostic](byte-only-smoke-summary.json) completes six opens and stops the owned app with available, clock-correlated counters and no trace loss. Six1,474,560-byte native maps remain. The [combined reply-copy diagnostic](combined-smoke-summary.json) also completes/stops; seven same-size maps remain. Every open still fits history, so these short runs neither qualify nor refute saturated collection. The byte-only ordinary amd64/386 cases are NOT_RUN; a separate combined protocol will test the unchanged saturated gate. An initial diagnostic launch with an incorrectly supplied build identifier stops before any open; its private failed receipt is preserved and has no memory verdict.

The [combined original screen](../2026-12-19-memory-owned-json/README.md) subsequently FAILs at4.704MiB/cycle; runtime integration and graph-copy changes are removed. The short trials remain diagnostic only.

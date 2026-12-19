# Complete bounded JSON decoding and explicit string storage — 2026-12-19

Original ordinary qualification pending. No new ordinary memory PASS or exact owning allocation stack claimed.

This candidate reconstructs fresh imported string values without changing UTF-16 code units, numbers, container identity/prototype, annotations or unknown metadata. The exactSHA-pinned Wails3.1.0 build integration consumes successful JSON responses through a standard streaming TextDecoder with at most32KiB per native decode call, joins all text and JSON.parse-s the full response. It explicitly uses request cache:no-store for normal dynamic runtime POSTs. There is no truncated/sampled body, new file/history cap, custom UTF-8 algorithm, forced collection, trim or native debug instrumentation in ordinary production. Error-response handling and runtime transport/cancellation remain upstream.

The field-copy/state regressions and six runtime equivalence/guard regressions pass, including900KiB bodies, UTF-16/UTF-8 boundaries, emoji/NUL/lone surrogates, BOM, malformed UTF-8 replacement, negative zero, opaque metadata, stream read errors, null/locked/consumed bodies and complete-response reads. The production build checks both exact upstream source SHA and actual patch inclusion. Node_modules are never edited. The dev-server transport remains upstream.

Earlier graph-copy/cache-policy/ownership candidates retain their full FAILs. The [four recent short diagnostics](../2026-12-19-memory-string-storage/README.md) still retain six1,474,560-byte maps after six opens; all six still fit history. Their lack of saturated collection prevents any ordinary verdict or owning-stack claim. Even a response-size correlation does not prove a text decoder or cache owner. V8 reported backing storage also does not explain the native growth.

This predeclared protocol tests source39c5cb53 production amd64 then386, only proceeding to386 if amd64 passes. The original harness, seed,36cycles/108files,28warmup/8measured,128rows,80history,3s/open,15s/cycle,4MiB/cycle tree slope and all other original gates remain unchanged. The finite ordinary result must determine acceptance; unrun cases remain NOT_RUN.

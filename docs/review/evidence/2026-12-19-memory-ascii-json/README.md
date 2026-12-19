# PDB-free response storage diagnosis — 2026-12-19

The [bounded prefix diagnosis](prefix-baseline-summary.json) reads only the
first 1,024 bytes of six exact-size, committed, readable private regions in
the descriptor-owned synthetic test renderer. Root executable/start, listener
ownership and the same renderer start are checked before and after reading.
OpenProcess uses only query/read rights; no write, collection or trim occurs.
The app is stopped. Raw prefixes, paths and process identities stay private.

All six 1,474,560-byte regions contain a UTF-16 JSON response prefix at byte 12,
each identifying a different one of the six imported synthetic files. Three
header words precede the text. This is consistent with the buffer-allocated
[Blink StringImpl layout](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/platform/wtf/text/string_impl.h),
which has reference count, length and flags, then 8- or 16-bit characters.
It is stronger evidence than the earlier size correlation, but does not
symbolically prove the allocation function, retaining owner or leak mechanism.

This separate two-cycle diagnostic keeps the original fixture, 128 rows,
3 seconds per open and 15 seconds per cycle; six results still fit history.
It is not saturated-history acceptance. The immutable original acceptance
harness and its criteria remain unchanged.

Next candidate: preserve every JSON value while avoiding a whole-response
16-bit backing string for mostly ASCII replies containing a few Unicode
characters. JSON Unicode escapes are a wire representation change only.
Tests must cover complete large bodies, numeric lexemes, opaque fields,
Unicode/surrogate pairs, write boundaries, errors and non-target responses.
Ordinary production amd64 body-rich qualification must run all 36 cycles,
108 distinct imports, 28 warmup/8 measured cycles, 80 history entries,
3 seconds/open and 15 seconds/cycle with the original budgets. Proceed to
the guarded 386 case only after amd64 passes; otherwise revert the candidate.

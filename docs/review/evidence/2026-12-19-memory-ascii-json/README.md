# PDB-free response storage diagnosis — 2026-12-19

**ASCII-only candidate rejected after unique-file regression FAIL.** The two
body-rich PASS receipts below belong only to source `cc820c80`; no complete
four-case qualification or current product fix is claimed from them.

The [bounded prefix diagnosis](prefix-baseline-summary.json) reads only the
first 1,024 bytes of six exact-size, committed, readable private regions in
the descriptor-owned synthetic test renderer. Root executable/start, listener
ownership and the same renderer start are checked before and after reading.
OpenProcess uses only query/read rights; no write, collection or trim occurs.
The app is stopped. Raw prefixes, paths and process identities stay private.

The [exact reader](prefix-reader.py) and [owned driver delta](prefix-driver.patch)
archive the PDB-free method. The reader is called only between the driver's
same-renderer ownership checks; it is not a stand-alone acceptance runner.
It queries region metadata with read/query-only access, then reads at most
1,024 bytes of each matching readable private region, with fixed bounds.
The delta includes the task workspace and scratch-relative import paths;
use corresponding fresh scratch paths when reproducing. Output remains
private and the driver stops the owned diagnostic app. The public summary
binds both private helper/driver bytes by SHA256.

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

## Representation intervention

Source `cc820c80` adds a Windows-only middleware on `/wails/runtime` JSON
replies. It preserves the complete JSON syntax and values, including number
lexemes and existing escapes, and uses Unicode escapes only when an ASCII
reply is smaller than a 16-bit representation. ASCII/Latin-1-only replies,
Unicode-heavy replies without a size benefit, invalid UTF-8, encoded bodies,
non-JSON replies and other paths retain their original bytes. It does not
change a file, body, row or history limit. Windows Wails already buffers these
responses; the middleware decides once after all writes, without claiming
streaming/flush support. Other platforms use the original handler.

Five new regressions pass on amd64 and the project's pinned guarded 386
runner: complete ~900 KiB body/unknown metadata/numeric-text preservation,
every split boundary through Unicode/emoji, non-target/error/invalid-byte
handling, write failures and the Unicode-heavy/Latin-1 fallback. The amd64
application suite, frontend state regressions and production frontend build
also pass. An unguarded 386 test launch reproduces the already documented
upstream POINT callback panic before tests; the guarded run passes. No SDK
module cache or production dependency version is changed.

The [separate native diagnostic](ascii-native-summary.json) completes six
opens with the original fixture and 3/15-second settling. The previous
1,471,284-byte allocation is replaced by six sampled 735,685–735,686-byte
allocations whose normalized stacks share 31 of 32 frames and a 29-frame
caller suffix with the prior large-allocation site. Two additional samples
of that size have a different stack; they are recorded separately. This is
an allocation-size intervention, not a symbolic retaining-owner diagnosis,
complete sampling coverage or an ordinary acceptance PASS. The same owned
renderer is reverified and the diagnostic app is stopped.

The [predeclared ordinary protocol](memory-protocol.json) binds both binaries,
the exact source and unchanged harness SHA. Four cases run sequentially:
body-rich amd64, body-rich guarded 386, unique amd64 and unique guarded 386.
Qualification stops at the first original-gate failure, preserving its data.

## Original ordinary outcomes and rejection

| Case | Verdict | Tree slope MiB/cycle | Tree delta MiB |
|---|---|---:|---:|
| Body-rich amd64 | PASS | 2.654646 | 14.519531 |
| Body-rich guarded 386 | PASS | 0.822917 | -6.800781 |
| Unique amd64 | FAIL | 12.442383 | 72.062500 |
| Unique guarded 386 | NOT_RUN after rejection | — | — |

Each completed case uses all 36 cycles and 108 distinct files. Independent
readback reproduces every verdict without rounding, excluding a sample,
extending a timing window or relaxing a budget. Original reports remain
`memory-*.json`; independently recomputed records are
`memory-readback-*.json`. Functional/fixture/identity checks pass in all three.
Native readback confirms complete final body-rich request/response bodies,
the selected first row, a visually checked star and exact Korean note on both
architectures. Unique readback confirms 512/512 rows, the selected first row,
omitted-body badge, star and note. The amd64 history page accessibility result
is truncated; no native count of all 80 cards is claimed. The unchanged
frontend source and state regressions preserve that capacity.

The unique failure has a 72.0625 MiB tree delta against 64 as well as the
12.442383 MiB/cycle slope against 4. App-private memory, handles and threads
pass. The late increase is in the renderer, not the Go app. Exact executable
and start identity are rechecked before stopping each owned app; no owned
descendants, test CA or actual user trust/proxy recovery records remain.

The ASCII-only product candidate is reverted. Its native representation
finding and finite body-rich PASS results remain valid for their exact
build. Follow-up must address duplicate current-view/history row ownership
as well as native response width, and repeat original ordinary qualification
for the new combined source. No failed receipt is replaced by a retry.

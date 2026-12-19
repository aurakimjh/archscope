# Avoid the idle analyzer during offline loading — 2026-12-19

Original ordinary memory qualification FAILs on amd64. Original criteria and earlier failures
remain unchanged. No allocator leak or new ordinary memory PASS is claimed.

Opening a file dispatches analyzeStart, clearing the old result and setting
running=true. Previously `showAnalyzer={!result}` therefore mounted an idle
LiveHttpAnalyzer while the file read was pending. Success immediately removed
it and mounted the file analyzer. This created a redundant analyzer subtree on
every reopen and temporarily showed an unrelated idle-capture view.

The live analyzer now stays off during a pending offline import, and a visible
localized loading status is shown. Initial idle capture, active recording and
failed-import recovery keep their existing live view. The old result is still
cleared immediately. Loaded rows, Raw bodies, notes, selection, eighty-card
history, immutable snapshot copying and backend wire data are unchanged.

Frontend state/provenance regressions and production build pass. This eliminates
a source-confirmed redundant mount path; the original full body-rich screen
must determine whether it is sufficient for the memory budget. Separate owned
allocator diagnosis is instrumented and is not used to qualify this change.

## Ordinary result

The 141858fb production amd64 run completes 36 cycles and 108 distinct opens in 925.114 seconds. Tree private delta 22.555 MiB passes 64, but slope 4.548 MiB/cycle exceeds the original 4. App private, handles, threads and stable identities pass. [Full original receipt](memory-body-rich-amd64.json) and [independent fixture/body/annotation/budget readback](memory-readback-body-rich-amd64.json) preserve FAIL and all points. The planned 386-only lifecycle trial is NOT_RUN after this failure; the subsequent complete-reply trial includes this lifecycle change. This redundant mount fix is not a qualified memory fix.

After measurement the native UI confirms 128/128, both final request/response body markers, selected first row, checked star and exact final note. The exact owned executable/start identity is rechecked before stopping that root. CA count is zero. [Native observation/cleanup](native-ui-cleanup-amd64.json). No acceptance condition was changed.

After the combined full-reply candidate also FAILs, this page lifecycle candidate is removed together with reply cloning. Current page source is restored exactly to5c0659e2. [Rejected combined patch](../2026-12-19-memory-reply-copy/rejected-reply-and-loading.patch).

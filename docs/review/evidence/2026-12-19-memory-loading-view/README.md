# Avoid the idle analyzer during offline loading — 2026-12-19

Native memory qualification is pending. Original criteria and earlier failures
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

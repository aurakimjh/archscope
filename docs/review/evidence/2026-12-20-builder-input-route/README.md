# Builder input-route follow-up — 2026-12-20

The Windows baseline delivered the custom request type to the portal but ended
the automated drag before a `dragover` or `drop`. In `40399035`, dragging an HTTP
row is handled inside the app. A primary pointer movement reveals the guide and
release on the guide or Builder loads the existing draft. An ordinary click or
release outside the target leaves the Builder closed. The draft loader still
requires an explicit Send action.

The operator reported that holding the first POST over the guide for one second
and releasing opened a POST draft. Opening the Builder for inspection later
showed the default empty GET. In a separate native automated drag in the same
fixed Windows amd64 window, the method, URL, editable headers and full UTF-8 body
matched the original. The Builder manages Content-Length separately. Both
ordinary Windows builds completed. [Pointer drag verification](pointer-drag-verification.json).

The records below describe the earlier `2fbe8eee` product and its diagnostic
builds. The criteria and T-613 status are preserved.

The [reported manual run was recovered](recovered-manual.json) by matching its
saved run ID after reopening the same owned profile. It exactly matches the
prepared record: only ready/default-draft entries, no recorded dragstart,
dragover, drop or load, and the last recorded draft is empty GET. The fresh
reopened run is not substituted for the old result. Its normal exit was not
requested by the fixture runner. These facts do not establish why input was
not observed: the old observer had no pointer or Builder-lifetime records.

Input surface/device clarification is required before requesting another held
drag: actual Windows app, remote desktop/screen sharing, or the image in chat.
No answer is assumed. No speculative product behavior fix is retained.

Follow-up: the user has now confirmed the earlier gesture was performed in the
actual Windows application with a physical mouse. That clarification is resolved.
[Local mouse follow-up](local-mouse-followup.json) records the current native-file
readback and source review. A new held gesture in the application-root observed
profile was requested; no new row input or completed drop has yet been recorded.
The prior absence of Builder-scoped records does not contradict the user's report.
No product fix or physical-drop PASS is inferred from the clarification alone.


## Pointer and native-file controls

[Native pointer control](pointer-control.json) confirms a real coordinate click
and the automatic gesture reach fixture row0: trusted mouse, left button and
draggable=true. Source inputs2, dragstart/enter/end1 each, over/drop0. After
native Close/reopen, the entire prior record prefix and pinned values remain.
The new root observer additionally records one expected Close blur; the initial
whole-counter-equality assumption is explicitly rejected, not relabeled as a
product failure or drag pass.

[Native file controls](native-file-control.json) verify serial, contiguous
records after `File.Sync` acknowledgements and owned app stop:32 entries in the
drag control and16 in the final click control. This removes the need to reopen
browser storage just to read a closed run. The actual receiver rejects missing/
foreign descriptors, invalid/oversized envelopes and exhausted limits; standalone
tests confirm exact Unicode append and unchanged bytes after refusals. It is
test-only behind `t613_trace`, writes only inside the owned task profile, and
accepts no caller-supplied filename. Final UI acknowledgements count successful
writes and retain error visibility after a later success.

The observer is now installed at the application root, with passive pointer
capture and Builder mount/unmount markers. It does not cancel events, capture
pointers, synthesize input or introduce mouseup-copy/drop fallbacks. Critical
drop/draft summaries also survive focus-record overflow. There is no raw body
or request payload in these logs. All observer code/attributes/title and the
native receiver were removed from product source; ordinary frontend artifacts,
state/build/parity-contract checks pass. [Validation](validation.json) also binds
the final diagnostic runtime build response. Initial diagnostic TS2550 is
preserved in the control receipt; indexed lookup corrected it with the original
compiler target. No new product drag bug or behavior fix is inferred.

## Earlier diagnostic handoff

The window was absent at readback after the reported held drag. The saved run
ended with a window blur and its last draft was the initial empty GET. The
reason the window exited is unknown. The same diagnostic executable and profile
were reopened and populated with the same 12 rows. A separate automated gesture
reached the floating target with the Builder MIME and ended 7 ms later without
a dragover, drop, or draft load. The physical retest begins by checking that a
click on the first POST increments the row-input counter in the current window.
[Held drag and restart readback](held-drop-readback.json).

The header of **ArchScope T613 native input route** displays live row-input,
drag, drop, and file-write counts. The profile's `.private-native-trace.jsonl`
preserves distinct run IDs and resets the sequence counter for each run.
[Original preparation](input-route-pending.json).

[Cleanup at initial preparation](cleanup.json) confirmed 49 recorded completed
identities absent, one seven-process case retained, zero test Root CAs and absent
trust/proxy recovery records. [Scope](scope.json) and [audit](verification.json)
preserve all251 task states, sixteen full-case boundaries, prior evidence and
original memory harness/budgets. The earlier diagnostic verdict was INCONCLUSIVE.
T-613 remains PENDING for the broader Windows acceptance criteria.

[Artifact hashes](artifact-sha256.json) bind the archive. Helpers are audit copies,
not a portable unattended suite. Private profiles, tokens, binaries, native log
files and raw process inventory remain local.

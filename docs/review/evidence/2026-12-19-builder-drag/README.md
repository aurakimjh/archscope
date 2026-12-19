# Windows Request Builder drag investigation — 2026-12-19

Baseline `62590441`; product fix `2fbe8eee`. Acceptance criteria, sixteen contract
cases and all251 numbered task states stay unchanged. T-613 remains PENDING.
All [prior INCONCLUSIVE evidence](../2026-12-19-t613-continuation/drag-comparison.json)
and rejected-copy-effect candidate remain unchanged.

## Findings and correction

The [native event trace](native-event-diagnosis.json) shows trusted dragstart,
dragenter on the visible collapsed Builder summary and dragend, with the custom
request MIME reaching the target. No dragover or drop occurs in that automated
gesture, so the payload-reading handler is never entered. Capture-phase
dragstart precedes row serialization; its initially empty type list does not
establish lost data. The trace labels JavaScript string length as bytes; it must
not be interpreted as a UTF-8 byte count. Microtask defaultPrevented/effect
values are not used to infer the final target-handler decision.

A separate confirmed placement bug hides the floating target inside closed
file tools. CSS fixed positioning does not escape that closed details ancestor.
The fix renders the existing target through a React portal into document.body.
Request serialization, MIME, allowed effects, load/cancellation/send logic,
source data, caps, Wails file-drop flags and security policy are unchanged.

The [native before/after probe](native-layout-comparison.json), using the same
immutable12-row source and documented native drag input, observes a closed
details ancestor/centre hit=false before, then document-body ownership/no
closed ancestor/centre hit=true after. This is a targeted ancestry/hit-test
qualification, not a completed drop or draft result. The read-only probes and
distinct diagnostic window titles are removed from the product.

## Revalidation and limits

[Immutable production amd64 and386 controls](native-production-copy.json), built
from exact source2fbe8eee without diagnostic code, verify native copy of POST,
URL, editable headers and complete Korean request body. After editing the draft,
selecting/copying the second original replaces the draft with the correct URL
and body. All12 source rows and both original second-row bodies remain; the
source file SHA256 is unchanged. No explicit Send is performed in these controls.
These are load-path controls and do not substitute for drag/drop acceptance.

[Validation](validation.json) records restored-source state regressions,
production frontend build, unchanged parity-report contract tests and both
guarded native production build hashes. Authenticated runtime capabilities from
each exact immutable executable independently return source2fbe8eee; Go version
metadata only supplies the architecture, not this custom trimpath build value.
All pass. Go behavior, actual capture
and memory workloads are unchanged and were not rerun here. Prior memory
qualification remains bound to source55b607a8, not relabeled as a new memory run.

[Physical comparison](manual-comparison.json) preserves the user's baseline
failure report. Subsequent inspection found the source closed, zero rows and no
new drag trace, so it cannot identify a request-row drop-handler failure. A fresh
window titled **ArchScope T613 drag verify** contains the original12 rows and
the corrected target, plus read-only event trace. Direct dragging to the
floating target remains pending; full native drag acceptance is INCONCLUSIVE.
No fallback mouseup, synthetic drop or implicit copy/send is introduced to make
an automated gesture appear to pass.

## Reproducibility and cleanup

[Executed harness archive](harness/README.md) contains the actual local helpers;
[trace instrumentation](trace-only.patch) and the
[corrected diagnostic build patch](trace-portal-only.patch) are separate from
the committed product fix. Inputs/readback use the
[computer-use skill](C:/Users/aurak/.codex/plugins/cache/openai-bundled/computer-use/26.1215.40051/skills/computer-use/SKILL.md).
No CDP or DOM events are used as native UI proof. Controller open is setup only.
Private descriptors/tokens, process identities and profiles are not published.

[Cleanup](final-cleanup.json) rechecks exact executable/start identities: all49
identities from the seven completed native cases are absent. One owned seven-
process candidate window is deliberately retained for the pending direct drag.
It is the only remaining fixture runner in this batch. CurrentUser Root
ArchScope CAs are zero; real trust/proxy recovery records are absent. No capture,
CA, proxy or security settings were changed, and no HTTP origin was started.

[Remaining inventory](remaining.json), [audit](verification.json) and
[artifact hashes](artifact-sha256.json) bind the scoped results. Full original/
reference/vendor/client, IME/OS-DPI, driver/service, isolated fault, official
signer/install, longer load/resource-pressure and independent acceptance gates
remain. Selected passes do not close the full Builder or T-613 contract.

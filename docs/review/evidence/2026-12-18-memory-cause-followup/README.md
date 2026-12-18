# Body-rich memory cause follow-up — 2026-12-18

**The native growth gate remains FAIL. No speculative memory patch is shipped.**

A candidate replaces `structuredClone` of backend-certified history rows with
independent immutable JSON containers sharing primitive body strings. The
original 36 cycles / 108 opens, 28 warmup / 8 measured, 80-card capacity,
3-second post-open and 15-second idle protocol completes in ordinary amd64
production. No other validation GUI runs during it. Source files and measured
process identities remain unchanged; functional checks pass. No GC or trim is
forced in this native run.

The tree slope is **4.186 MiB/cycle**, exceeding the unchanged **4 MiB/cycle**
limit; the window delta is 18.961 MiB, within 64 MiB. App-private, handles and
threads remain within their budgets. The final native UI exposes 128/128 rows,
first-row selection and both `synthetic-*-107-0-` bodies in the semantic Raw
view. The owned app exits and no ArchScope test CA is present.
[Full candidate receipt](rejected-candidate-amd64.json) and
[analysis](analysis.json) preserve the failure. The
[rejected patch](rejected-candidate.patch) is evidence only; the product
workspace source is restored to its committed implementation.

Isolated Node diagnostics are separate, with explicit GC confined to that
diagnostic process. Both implementations retain 80 arrays / 10,240 rows, clear
their registry, and leave about 0.24 MiB above the initial retained heap after
clear. Final retained heaps are about 47.98 / 46.34 MiB, but the candidate's
small-body snapshot allocation rises from 619.1 to 853.5 KiB. This does not
support accepting it as the native memory fix. See
[original](retention-original.json), [candidate](retention-candidate.json), and
the [allocation](allocation-original.json) [comparison](allocation-candidate.json).

A descriptor-owned post-run `VirtualQueryEx` walk reads region metadata only,
never process-memory bytes. It observes about 339.2 MiB of private read/write
committed regions in the renderer. [Region receipt](renderer-regions.json)
does not identify an allocator, live objects, a native leak or fragmentation.
OS commitment and V8 retained-heap figures are different accounting domains.
The earlier numeric DOM/listener reclamation and unavailable native allocation
trace remain relevant; no exact allocator cause is established here.

The new diagnostic scripts reproduce isolated allocation comparison and owned
renderer region accounting. T-613 stays PENDING. The original amd64/x86 body-rich
FAILs are retained; no reduced history, sampled-row exclusion, delayed window,
threshold rounding, GC, trim or dump-policy exception is used to force a PASS.

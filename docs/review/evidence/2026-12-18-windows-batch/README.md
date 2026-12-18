# Windows completion batch — 2026-12-18

This batch runs the remaining feasible work in ordinary Windows, commits each
task separately, and prepares one final publication. It supersedes earlier
sandbox-denied execution descriptions without changing historical receipts or
numbered task states. **Scoped passes do not close the full acceptance matrix.**

| Work | Observed result | Evidence |
|---|---|---|
| Full native Go suites, amd64 / guarded x86 | 132 passing packages each; native COM 26 tests each; real TCP owner 50/50 each | [Native suites](../2026-12-18-windows-native-completion/README.md) |
| Local HTTP and native WebView2 capture | Exact standalone subset PASS, metadata 18/18 each, x86 bodies 19/19; x64 bodies gated by SEC-10 | [Capture](../2026-12-18-windows-capture-completion/README.md) |
| Ordinary body-rich import memory | Both FAIL original 4 MiB/cycle tree budget: amd64 4.214, x86 4.043; amd64 warmup interaction caveat retained | [Memory](../2026-12-18-windows-memory-completion/README.md) |
| Renderer numeric / native heap diagnosis | 36-cycle numeric capture completes; DOM/listeners reclaim; heap trace has no usable allocation attribution, allocation bytes unknown | [Diagnosis](../2026-12-18-windows-memory-diagnosis/README.md) |
| Installed PowerPoint SVG / PNG round trip | 28 slides reopen/render; 14 normalized SVG semantics/geometry and 14 exact PNG members PASS; original SVG byte-drift FAIL retained | [Office](../2026-12-18-windows-office-completion/README.md) |
| Installed HTTP Analyzer reference COM | Original public fixture plus seven derived cases save/reimport PASS; no original private traffic is published | [Reference](../2026-12-18-windows-reference-completion/README.md) |
| Actual Chrome HTTPS and proxy recovery | Capture FAIL at 90 seconds; normal stop / forced exit PASS, all four settings restored in 1,459 / 1,831 ms; Chrome pages checked; owned app and test CAs absent | [Chrome](../2026-12-18-windows-https-completion/README.md) |

The source changes normalize only the optional sibling checkout's CRLF test
comparison, collapse the live process list while allowing locked inspection,
correct the visible-pane geometry check, preserve the reference COM server's
lifetime in its verifier, and observe proxy recovery independently of Windows
CA-removal consent. Bounded numeric/heap diagnosis tools retain ownership checks
and unavailable results. No memory budget, security gate, capture predicate or
independent verdict is relaxed.

The final Node suite is **114/114 PASS**. Full native suites and frontend builds
are pinned to their task receipts; they were not needlessly repeated after
documentation-only changes. The final production Chrome binary identifies
`dab8ace8ff4ff75a7e07b7d64a44d3967b8ad8cb`; later commits add evidence only.
Generated binaries, profiles, tokens, user traffic, raw ETL and Office metadata
remain private scratch and are excluded from publication.

Remaining acceptance includes the failed Chrome MITM capture, failed ordinary
body-rich memory budgets and allocator attribution, x64 body policy gate,
complete standalone/vendor/early-bound contracts, full Office/reference matrix,
physical keyboard/IME and OS-DPI/locale checks, actual driver/installer/signer
conditions and independent review. T-601/T-611/T-627/T-663/T-664 stay REVIEW,
T-613 stays PENDING, and T-654/T-662 stay TODO. No new hardware or natural memory
event is manufactured to close those two TODO gates.

The current queue in [work_status.md](../../../../work_status.md) reflects these
latest outcomes. [Final integrity receipt](validation.json) records the changed
tracked-file checks. All task commits are published together only after this
batch's verification and reconciliation finish.

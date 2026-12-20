# T-613 Windows follow-up

The existing parity contract remains the acceptance authority. Request Builder
drop completion is recorded in the [previous Windows run](../2026-12-20-builder-input-route/pointer-drag-verification.json).

The Windows [amd64](session-amd64.json) and [386](session-386.json) production
executables from `40399035` saved and reopened three filtered requests in both
ArchScope session and HAR formats. The output retained ID order after removing
duplicate IDs, the selected failed request, receiving/failed/complete states,
Unicode annotations, and all six original request and response bodies. Empty
filter results reopened with no selection. A stale ID failed before creating
an output file. A truncated session was refused. The original and derived
input files retained their SHA-256 digests. [Native readback](session-ui.json)
confirms the three displayed rows and the restored second request and response
bodies for `case=2` on both architectures.

The first run compared explicit `false` with a missing optional `starred`
field. The final comparator uses the schema defaults only for absent `starred`,
`comment`, and `error`. Nondefault values and the bodies still compare exactly.
[Executed harness](session-matrix.mjs).

The Windows amd64 recovery run used the maintained 12-request procedure with
body capture disabled and a Docker fixture bound to Windows loopback. After
forced termination, the restarted app removed 62 bytes from two uncommitted
artifacts and preserved the IDs and bytes of all 12 committed transactions.
The recovered session saved and reopened. The expanded session summary showed
one recovered session, 12 records and 62 B discarded, and the reopened grid
showed 12 of 12 rows. [Controller receipt](recovery-amd64.json),
[native readback](recovery-ui.json), [fixture origin](loopback-origin.mjs).

This run covered forced process exit and synthetic orphan cleanup. The existing
duration, pressure, disk exhaustion, and power-loss gates retain their scope.

Windows accessibility originally reported `100` for the detail splitter
because the control omitted its range. `5b836c1d` reports the minimum and current
layout limit from the same calculation that bounds resizing. Native keyboard
readback observed `160 → 184 → 208 → 184` on both architectures, including
Home reset. An amd64 mouse drag raised the height from 184 to 244 px.
[Splitter results and build digests](grid-verification.json).

The [remaining inventory](remaining.json) updates SESSION-01, GRID-01,
BUILDER-01, and LONG-01 within their original case definitions. The broader
T-613 verification still includes reference and vendor interoperability, driver
and service reach, actual OS DPI and IME, installer/signing, longer load and
pressure runs, isolated fault conditions, and independent review.
[Final audit](verification.json) and [artifact hashes](artifact-sha256.json).

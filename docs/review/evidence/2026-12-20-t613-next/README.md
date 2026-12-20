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

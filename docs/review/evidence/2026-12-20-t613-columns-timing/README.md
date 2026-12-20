# Windows transaction columns and timing verification

The baseline header supported sorting. A mouse drag over another header or the
edge of a column left the order and width unchanged. `5b2d898d` adds a grip for
moving the column and a separator for resizing. The existing column preferences,
48–800 px limits, and table sort action remain in use.

Windows amd64 moved Method after Host and resized it from 72 to 112 px. Windows
386 moved Method after Status and exercised both 48 and 800 px boundaries. Both
reopened the same six requests after a normal process exit and restored the
changed column order and width. The 386 separator also responded to Left with
an 8 px decrease. After reordering, clicking the Duration header sorted the
rows within each process group. [Column receipts](columns.json).

The [six-request fixture](timing.httpsession) is synthetic. The [launcher](launch.mjs)
opens it through an isolated controller profile. The UI actions use Windows
pointer or keyboard input and accessibility readback.

Windows amd64 preserved the 250 ms known total across the two perspectives
while changing the measured wait from 205 to 240 ms. Unknown phases remained
distinct from not-applicable phases. The summary's 5xx filter narrowed six rows
to two, with a 580 ms range and offsets of 0 and 400 ms within the filtered
process. Combining the status filter with inclusive bounds of 250–250 ms
retained one row. Moving the upper bound to 249 ms produced an empty grid. The
error filter included the HTTP errors and the failed request without an HTTP
status. Adding its URL narrowed to one row and its timing tab showed that no
phases were recorded. On 386 the URL and a 251 ms minimum kept only the 300 ms
request, whose upstream wait was 255 ms. [Timing readbacks](timing.json).

The timing cases use saved fixture data. Live/reference combinations, remaining
optional-column combinations, OS DPI, and broader T-613 gates remain in the
[acceptance inventory](remaining.json). [Validation](verification.json),
[artifact hashes](artifact-sha256.json).

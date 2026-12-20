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

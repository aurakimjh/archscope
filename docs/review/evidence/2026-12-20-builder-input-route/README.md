# Builder input-route follow-up — 2026-12-20

Baseline `e948fd86`; product remains `2fbe8eee`. Existing criteria and historical
evidence are unchanged. Full native drag and T-613 remain unclosed.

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

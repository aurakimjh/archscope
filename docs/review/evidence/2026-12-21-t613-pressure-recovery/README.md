# T-613 Windows resource and recovery checks

## Force termination and restart on 386

The maintained Windows recovery procedure used production source `5b2d898d`,
an isolated WebView and capture store, the Docker HTTP loopback fixture, and
12 requests with bodies disabled. The harness recorded the committed rows,
terminated the owned desktop and added one unfinished rolling file and one
unreferenced synthetic blob while the process was stopped.

Restart preserved all 12 IDs and their committed bytes, removed both orphan
files and saved and reopened the session with the original selection. The
native session summary showed one recovered session, 12 rows and 62 B discarded.
The reopened grid displayed 12 of 12 rows and the selected first GET with
`HTTP/1.1 200 OK`. The maintained independent comparator matched every field
under its policy, including default annotations. The loopback port is redacted
in the native excerpt. [Controller result](recovery-386.json),
[native readback](recovery-386-native.json),
[store-to-export comparison](recovery-386-independent.json).

This complements the [previous amd64 run](../2026-12-20-t613-next/README.md).
The test covers interruption of an owned process and recovery of uncommitted
artifacts. Actual Windows disk exhaustion, power loss and service or driver
interruption remain open.

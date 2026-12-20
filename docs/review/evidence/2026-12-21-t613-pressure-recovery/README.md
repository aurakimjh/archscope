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

## Sustained Windows store write contention

On both production architectures a Windows reader held the fixture manifest
open without delete sharing after six requests committed. One more GET received
HTTP 200 from the isolated origin. The capture writer exhausted its existing
bounded replacement retries, reported the write error and stopped in the
recoverable state. Both native windows displayed the error and 7 captured /
6 persisted / 6 retained. The manifest and all six committed files were
unchanged while the lock remained held. Staging files were removed.

After the reader closed, each app saved and reopened the six original rows with
their selection. All fields matched the independent store comparison. A new
capture finalized and showed four persisted and four retained requests.
[amd64](manifest-lock-amd64.json), [386](manifest-lock-386.json),
[native fault and retry](manifest-lock-native.json).

The [exact runner snapshot](windows-manifest-lock.mjs) uses private descriptor
files and loopback requests. Copy it to `.tmp/<run-parent>/windows-manifest-lock.mjs`
to preserve its relative import, then run it from the repository root with a
production executable, a new output directory and the synthetic origin address.
It waits for `native-fault-observed.flag` only after it verifies the held lock,
unchanged storage and recoverable controller state. Acknowledge that flag after
observing the native error and counters. The lock is confined to the new store.

## Existing reserve and queue checks

Eight focused store and pipeline regressions passed on each Windows
architecture. They cover the existing reserve refusal and retry, rolling
recovery, file reader contention and renderer/writer backpressure behavior.
The existing Linux Docker race test used the same bounded 600 MiB tmpfs and
the default 512 MiB reserve. It rejected the append at 535,822,336 free bytes
with zero rows published. Reclaiming the temporary filler restored space and
the append saved one row. [Regression and reserve results](pressure-regressions.json).

## TCP port contention during the Windows engine lifecycle test

The first concurrent post-GC runs stopped after 13 full cycles on amd64 and 11
on 386. The error text did not include the HTTP status. Both incomplete
reports were written at the same second as Windows `Tcpip` event 4227, which
reported an outbound connection failure because the local endpoint had
recently been used for the same remote endpoint. A following snapshot counted
12,784 loopback `TIME_WAIT` sockets. A separate pre-fix amd64 run completed all
24 cycles. [First amd64 attempt](engine-amd64-first-attempt.json),
[first 386 attempt](engine-386-first-attempt.json),
[OS observation](first-engine-attempt-pressure.json),
[sequential control](engine-amd64-sequential-control.json).

`2150f813` scopes the plain HTTP upstream pool to the explicit proxy's client
connection. Idle connections close when that client disconnects or switches
to CONNECT. The regression previously observed three upstream connections
across three GETs. It now verifies reuse for the same client, separate upstream
connections for different clients, and cleanup on disconnect and proxy stop.
The Windows capture package suites passed on both architectures, as did the
proxy race suite in Linux Docker.

The fixed concurrent pair both completed the unchanged 24-cycle workload of
12,288 requests per architecture. Heap growth after test-process GC was
430,200 B on amd64 and 237,708 B on 386. Object deltas were 54 and 359 and
goroutine deltas were zero. The existing heap, object and goroutine budgets
passed, and the Windows log had no new 4227/4231 events in the paired interval.
[amd64](engine-amd64-pair.json), [386](engine-386-pair.json),
[paired interval](fixed-engine-retest.json).

The fixed Windows production builds also repeated both native fault scenarios
on each architecture. The six previously committed rows survived write
contention and the next capture finalized four rows. Each forced restart
preserved 12 rows, removed the 62 B of owned orphan files, and reopened the
selected GET. The independent store checks matched the respective exports.
[Fixed native and independent results](fixed-native-fault-rechecks.json).

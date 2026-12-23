# T-613 V7.6.4 live COM and session cookies

## x64 type-library lookup

The original 64-bit client reproduced `TYPE_E_LIBNOTREGISTERED`. The original
stand-alone and base type libraries loaded successfully through
`LoadRegTypeLib` in the same bitness. The effective stand-alone IID mapping
pointed to an unavailable ArchScope test type library. The owner marker named
a Go test executable that no longer existed.

The repair backed up and removed 29 interfaces owned by that exact test in
the 64-bit current-user view. The original vendor mapping became effective.
The original x86 and x64 clients then returned identical observations for the
same 16 public rows. The remoting test now checks both machine views before
creating temporary user mappings. It skipped on the host with vendor metadata
and passed on amd64 and 386 in the clean guest.
[Registry probe](registry-probe.ps1) · [Before and after receipt](x64-type-library.json)

Windows uses registry metadata to resolve type libraries and exposes different
views for some COM keys. The successful vendor library load and the repaired
IID binding distinguish this case from a missing vendor binary.
[Microsoft LoadRegTypeLib reference](https://learn.microsoft.com/en-us/windows/win32/api/oleauto/nf-oleauto-loadregtypelib) ·
[Microsoft WOW64 registry reference](https://learn.microsoft.com/en-us/windows/win32/winprog64/shared-registry-keys)

## ArchScope live baseline

Both desktop builds ran in the isolated Windows 11 LTSC guest with the explicit
proxy. The vendor-typed x64 and x86 clients subscribed to a real
out-of-process connection point. Each received OnNewEntry and a completed
OnUpdateEntry for the kept request. Each used the by-reference DiscardIt flag
on the next request. A paused request passed through, and a later request
committed after Unadvise without another callback.

The host-only peer independently saw all four requests per build return
HTTP 200. The durable store and stopped log contained only the kept and
post-Unadvise requests with confirmed attribution. The capture used
metadata-only rows.

Two separate WinINet processes held synthetic in-memory session cookies. The
COM reset returned `0x80020009` and both markers remained present. The selected
process then reset its own WinINet session and lost its marker while the other
process retained its own. The test exercised only owned fixture cookies.
[ArchScope receipts](archscope-live.json) ·
[Microsoft WinINet cookie scope](https://learn.microsoft.com/en-us/windows/win32/wininet/managing-cookies)

The [typed client](VendorLive.cs) uses the existing V7.6.4 imported type
libraries for both architectures. The [guest runner](run-live.ps1) starts it
under the isolated test account. The [host peer](peer.mjs) serves only the
synthetic routes on the host-only adapter.

## Original event subscription

The installed original accepted Advise and Unadvise on its ILogEvents
connection point on the log from both x86 and x64 early-bound clients while
idle. Windows cancelled the first isolated install request. A later approved
run installed V7.6.4.508 in the guest and started the original NetFilter
driver. The installer matched the published package hash and the installed
executable matched the prior reference. [Original idle and first install receipt](reference-idle.json) ·
[Windows Package Manager installer manifest](https://github.com/microsoft/winget-pkgs/blob/master/manifests/i/IEInspector/HTTPAnalyzer/7.6.4/IEInspector.HTTPAnalyzer.installer.yaml)

## Live comparison on 2026-12-22

The original accepted live subscription on its log without firing callbacks.
The bundled Automation samples use the controller as the event source. On
that connection point both original clients received OnNewEntry, discarded
the requested row, and stopped receiving events after Unadvise. ArchScope
previously returned E_NOINTERFACE from the controller. Both fixed Windows
builds passed the same live sequence through the controller and through the
existing log subscription. The peer returned HTTP 200 to all four requests
in each run. Only the kept and post-Unadvise requests were present in the
stopped logs and the ArchScope durable store. The original used its
NetFilter driver and ArchScope used the explicit proxy. The final x86
desktop build used the repository Windows build wrapper for the pinned
Wails callback ABI.

Original callback timing differed in this fixture. The x86 client saw two
completed OnNewEntry callbacks and no updates. The x64 client saw an
incomplete OnNewEntry for the kept request and intermediate OnUpdateEntry
callbacks. Both of its saved rows were complete. ArchScope fired OnNewEntry
before admission and delivered a completed OnUpdateEntry after commit on
both builds. Exact callback timing remains open.
[IEInspector event documentation](https://www.ieinspector.com/httpanalyzer/newinv3)

The original DeleteSessionCookies call returned normally in both client
runs. The selected x86 WinINet process lost its marker, while the selected
x64 WinINet process retained it. The independent sentinel retained its
marker in both runs. ArchScope returned 0x80020009 and preserved both
markers. The positive control cleared the selected marker inside its owning
process each time. Determining the cause of the original outcomes requires
testing the client and selected process bitness independently.
[Microsoft WinINet cookie scope](https://learn.microsoft.com/en-us/windows/win32/wininet/managing-cookies)

The fresh V7 format-6 exports exposed a reader restriction tied to the
original fixture's adapter identifier. The fixed reader accepted the
adapter identifier in both genuine exports and reopened their two completed
HTTP 200 rows. The regression test also checks that the reader preserves
the identifier in a byte-for-byte round trip and refuses malformed
identifiers.

The guest was rolled back to its pre-install snapshot, disconnected and
powered off. The host-only peer was stopped.
[Live comparison and cleanup receipt](reference-live.json)

The Windows desktop, COM automation and HALOG packages passed on amd64 and
386. A broader test run found a proxy timeout in
`TestInformationalRedirectAndConnectionEvidence` and a Request Builder
failure in `TestContentEncodingIdentityAndRepeatedHeaderBoundaries`. Both
reproduced on the previous remote commit, `129a52c8`.

## Cross-bitness timing and session-cookie comparison

The owned WinINet process and the COM client were built and selected
independently at 32 and 64 bits. All eight reference runs returned normally
from DeleteSessionCookies. The selected 32-bit process lost its cookie with
either COM client. The selected 64-bit process retained its cookie with
either COM client. Each independent sentinel retained its own cookie, and
every owning-process reset cleared only its selected test cookie. These
results identify the selected process bitness as the differentiating factor
in this fixture. The vendor's internal reason for the difference remains
unverified. WinINet documents that an in-memory session cookie is available
only to the process that created it.
[Microsoft WinINet cookie scope](https://learn.microsoft.com/en-us/windows/win32/wininet/managing-cookies)

All four original combinations delivered OnNewEntry with an incomplete
entry and an unknown status before WinINet reported the response headers
in the paced response. Each delivered a completed HTTP 200 update after
the client read the final body bytes.
The fast response had a late OnNewEntry and no completed OnUpdateEntry in
the standard window. Two separate fast runs also went seven more seconds
without a completed update before the next request. Both stopped rows still
reopened as complete. The paced fixture changes both the response duration
and the amount of data, so the results compare those two response profiles
as a whole.

ArchScope has a different event path. The capture writer runs the
OnNewEntry admission decision with the completed transaction before
storage. OnUpdateEntry is read from the committed rows. In the four paced
runs, the original delivered OnNewEntry 2.28 to 2.33 seconds before the
client finished reading the body. ArchScope delivered it 5 to 36 ms after
that point. Matching the original's early notifications requires an
in-flight entry and a discard decision that remains effective through
final persistence.
[IEInspector event documentation](https://www.ieinspector.com/httpanalyzer/newinv3)

All eight ArchScope runs delivered a completed update and passed discard
and unsubscribe checks. Their native exports and durable journals each
contained only the two retained requests. ArchScope preserved both cookie
markers in every combination and returned its existing COM error. The
Windows COM and admission package tests passed on amd64 and 386.

The fixture now records the header and body boundaries using the same
guest performance counter as the COM sink. A Windows sharing violation in
one trial was resolved by retrying just the file handoff inside the
existing timeout. The standard callback deadline was kept for both
profiles and the extended observation ran as a separate diagnostic.
The guest was restored and powered off, and the fixture listener was
stopped after the final run.
[Cross-bitness and timing receipt](reference-timing-matrix.json)

## In-flight ArchScope admission

The Windows COM sink now receives a redacted, incomplete OnNewEntry before
response headers are available. Its decision follows the request ID and
capture generation through persistence and survives unsubscribe and live
row eviction. A kept request still produces one completed OnUpdateEntry
after storage. Requests without an early decision use the existing
pre-storage callback.

In the isolated VirtualBox guest, production amd64 and 386 both passed the
fast and paced variants through the controller. The same tests paced the
discarded response as well as the kept response. Both requests started with
an incomplete callback and status -1. The peer returned HTTP 200 and the
client read each response to the end. DiscardIt suppressed the discarded
row in the journal, stopped COM log, and reopened HALOG. The existing Log
connection point also passed on both architectures. Pause, resume and
unsubscribe still excluded the expected callbacks and rows.

The first cold baseline run omitted the kept request and delivered no
completed update. A same-conditions repeat and the paced baseline showed
completed metadata at the first callback with both retained rows. The
corrected runs used the same admission and completed-update deadlines.
The isolated guest was restored and powered off after validation.
[Windows in-flight admission receipt](archscope-inflight.json)

## Reference update cadence and response progress

Four live V7.6.4.508 runs compared the x86 and x64 clients with two
request orders. Each run used eight response profiles. The fixture varied
header delay and final-body delay independently while keeping each
profile's body bytes fixed. It also held one fast request handle open for
800 ms after EOF. The standard three-second callback window remained in
place. The two first fast profiles had a separate seven-second extension.

When the split response ran first, V7 sent five incomplete updates before
and during the response, followed by one completed update. The median
incomplete interval was about 408 ms in both client runs. Its intermediate
snapshots kept status -1 and zero received bytes even after the first body
data. When the small immediate response ran first, V7 repeatedly reported
HTTP 200 with unchanged received bytes after EOF and never issued a
completed update while subscribed. Later immediate responses arrived
already complete in OnNewEntry and produced no separate completion
callback. Delaying headers alone or the final body bytes produced a
completed update for the same payload. Holding the completed client's
handle open did not produce another callback in its tested position.
All 36 stopped native rows reopened as complete.
[IEInspector event documentation](https://www.ieinspector.com/httpanalyzer/newinv3)

ArchScope now reports a distinct incomplete update when it has parsed the
response headers for an admitted request and the response is still in
flight at the existing poll. The durable completion remains a separate
update for fast and delayed responses. The intermediate view stays out
of the saved log and is coalesced when its metadata is unchanged.
Reference polling cadence, intermediate metadata and the short-response
completion differences remain recorded compatibility gaps.

Windows amd64 and 386 each passed all eight profiles. Both delivered one
incomplete HTTP 200 update before EOF for the large tail-delayed and
split responses. All sixteen retained profile requests delivered one
completed update, including the immediate traffic. The journal and
reopened HALOG also excluded the paced DiscardIt request on both builds.
The scoped Windows package tests passed, and the guest was restored
offline after collecting the evidence.

The [fixture](VendorLive.cs) uses `test-cadence` with `fast` for the
small-first order and `paced` for the split-first order. The response
shape comes from each route. The `observe` window adds the two extended
observations.
[Native callback cadence and storage receipt](callback-cadence.json)

## Periodic updates for the first admitted request

The four archived V7.6.4 runs were checked again against their native
exports. All 36 rows reopened as complete. With the same split response,
the reference produced repeated incomplete updates about 408 ms apart in
first position and no incomplete updates in a later position. The first
small immediate response could keep reporting an unchanged incomplete
snapshot after EOF and omit completion throughout the extended
observation. Later immediate responses arrived complete in OnNewEntry
without a separate completion update. The fresh reference installation
request for that comparison closed before approval. A subsequent approved
installation produced the native comparison below.

ArchScope refreshes the first admitted request in each capture generation
at a nominal 400 ms interval while the request is still in flight. This
also covers the wait for headers. Later requests have the same
response-header update path, and every committed request still produces
one completed update. The normal COM poll and admission deadline are
unchanged.

The Windows amd64 and 386 builds ran the fast-first and split-first
profiles in VirtualBox. They repeated the first pending split response
while it was active, with median intervals of 404.3 ms on amd64 and
398.9 ms on 386. The same split response later in the capture
produced one header update followed by one completion. Both architectures
retained one completion for every immediate response. A separate paced
discard check on each architecture confirmed full HTTP 200 forwarding
without a discarded row in the journal or reopened HALOG.

The fixture uses `test-repeat` with `fast` or `paced`
to select the first request. It sends two identical split responses in
each sequence. The `large-first` order is available for a follow-up
reference run. After the tests, the guest was powered off and restored
to the isolated pre-install snapshot, and the test peer was stopped.
[Fixture source](VendorLive.cs) · [Periodic callback and storage receipt](callback-repeat.json)

## Approved V7.6.4.508 guest rerun

The guest installed V7.6.4.508 from the same pinned package and reported
the expected installed executable hash. Both typed clients ran the
split-first order through the native NetFilter capture. Both saw a
pending OnNewEntry and a completed OnUpdateEntry on each of the two
split responses. The initial x64 run produced six interim updates on
the first response with a median of 408.6 ms. Its interim status and
received-byte values stayed at `-1` and `0` until completion. The initial
x86 run produced no interim updates. The later identical split response
completed without interim callbacks on either client.

In those split-first runs, each of the three immediate responses was
already complete in OnNewEntry and produced no separate completed
update. The six saved rows in each native HALOG reopened as complete.
The new runs used the same 3 s completion window and 7 s additional
observation for the primary immediate responses. ArchScope's acceptance
condition still requires one completed update after its early pending
OnNewEntry.

The mixed x86 fast-first run lost Guest Control before the fixture saved
its log. A focused retry timed out before the first request reached the
peer. The guest's HTTP readiness probe continued to fail after warm and
cold restarts, while the host could reach the local listener. The new
first-immediate and repeat-confirmation cases therefore remain incomplete.
The archived first-immediate observations were rechecked and all 36
archived rows reopened as complete. The guest was restored to its
pre-install snapshot and the test peer was stopped.
[Fresh reference results, interruptions and cleanup](callback-repeat-reference.json)

## Host-only peer recovery and fast-first control

The clean guest reached the peer after a boot with its host-only adapter
attached. The first HTTP probe after reattachment failed while the guest
already had its expected address. The retry completed the
TCP handshake and received HTTP 404 from the peer. The virtual NIC trace
contains the successful handshake and no extra TCP SYN for the failed
attempt. Both observations preceded installation of the vendor driver.
This establishes a transient guest readiness gap after reattachment. The
cause of the earlier sustained failure with the vendor installed remains
open.

The guest runner now verifies direct HTTP reachability before it creates
the fixture or starts capture. A control with the isolated cable
disconnected exited at the readiness check and created no capture
fixture. Reconnecting the cable restored the path. The focused
`test-fast-cadence` fixture sends only immediate responses and can place
the 27-byte or 16,227-byte response first. The 3 s completion window and
7 s additional observation for the primary immediate responses are
unchanged. The readiness probe precedes capture and has no fixture marker.

The ArchScope x86 control and the subsequent x64 diagnostic run each
delivered one completed update per retained immediate response. The first
two x64 starts forwarded the first request with HTTP 200 and delivered a
pending OnNewEntry. The resulting captures contained three rows each,
with the first row and its completed update absent. The fixture recorded
the callback and export outcomes. The specific admission failure remains
open. The existing 500 ms admission deadline and acceptance criteria
were retained.

Windows canceled both reference installation requests for the recovery
control. The subsequent approved rerun appears below. The saved x86 and x64
reference runs again showed incomplete updates after the first small
response reached EOF and no completed update within the extended
observation. Their saved rows reopened as complete.
[Network recovery and fast-first receipt](fast-first-peer-recovery.json)

## Approved fast-first V7.6.4.508 rerun

The installed reference executable matched the pinned version and hash.
With NetFilter running, the direct HTTP probe reached the host-only peer
before capture. After each of the four runs, the first probe failed to
connect and the next received the expected HTTP 404. The guest runner
kept the same 3 s completion window and 7 s extended observation for the
primary immediate responses.

| Client and selected process | First response body | First `OnNewEntry` | Post-EOF incomplete updates | Median interval | Completed update |
| --- | ---: | --- | ---: | ---: | --- |
| x86 | 27 B | Pending | 58 | 407.5 ms | Absent |
| x86 | 16,227 B | Pending | 58 | 408.3 ms | Absent |
| x64 | 27 B | Complete | 0 | — | Absent |
| x64 | 16,227 B | Complete | 0 | — | Absent |

The post-EOF totals span each capture. The x86 callbacks continued within
the extended first-response observation. All later immediate responses
were already complete in `OnNewEntry`, and all 16 retained rows reopened
as complete. The peer handled 24 synthetic HTTP requests across the four
runs, including the discard, pause and Unadvise controls.

An older x64 fast-first run also showed pending updates after EOF. The
external observations establish both callback patterns and leave the
vendor's trigger for the pending pattern open. ArchScope retains the
existing contract of one completed update per committed request after an
early pending `OnNewEntry`. The guest was restored to the pre-install
snapshot and the temporary peer was stopped.
[Approved fast-first reference receipt](reference-fast-first.json)

## First callback state after WinINet closed the request

Six archived fast-first runs were rechecked against their native exports
and WinINet timestamps. The first `OnNewEntry` arrived after EOF and
after the request handle closed in all six runs. Each callback already
reported HTTP 200. All six first rows reopened as complete.

The four runs that reported a pending first entry continued sending
incomplete updates. Both x86 and x64 appeared in those four runs. The two
runs whose first entry arrived complete produced no updates. None of
the six emitted a separate completed update for the first response.
Completion of the WinINet request therefore did not distinguish the
two observed callback patterns.

The approved follow-up installed and verified V7.6.4.508. The peer
responded from the isolated guest before testing. Windows then recorded
a bug check and restarted the guest before the first run produced a
callback record. Direct verification after reboot confirmed the same
installed executable. The warm reboot and cable reconnect left the
peer unreachable. Guest Control timed out after a cold boot and a host
peer restart. That attempt ended before the live comparison of immediate
dispatch and a two-second wait after subscription.
[Timestamp recheck and guest recovery record](reference-fast-first-state.json)

## First fast response with a two-second subscription wait

The pre-install snapshot restored Guest Control. Direct probes reached
the host-only peer on the fourth attempt before and after installation.
The peer answered on the first check after each capture. This rerun used
direct HTTP readiness checks and left virtual NIC tracing disabled.

The `test-fast-cadence-settled` fixture pumps COM messages for 2 s after
`Advise` and before dispatching the first request. The original
`test-fast-cadence` profile dispatches immediately. Both use a 27-byte
first response in this comparison. The standard 3 s completion window
and 7 s additional observation remained in effect. Each bitness and
wait combination ran twice.

| Client and selected process | Wait after `Advise` | First entry pending | Median repeated update intervals |
| --- | ---: | ---: | --- |
| x86 | 0 ms | 2 of 2 | 407.1 ms, 407.3 ms |
| x86 | 2,000 ms | 2 of 2 | 407.3 ms, 407.5 ms |
| x64 | 0 ms | 2 of 2 | 407.2 ms, 407.4 ms |
| x64 | 2,000 ms | 2 of 2 | 407.1 ms, 407.2 ms |

The first `OnNewEntry` arrived 169.1–329.1 ms after WinINet closed the
request handle. Each first row reported HTTP 200, stayed incomplete
through 19–24 updates in the extended observation window and produced
no separate completion update. Later immediate responses were complete
in `OnNewEntry` and produced no updates. All 32 saved rows reopened as
complete, and the peer returned HTTP 200 to all 48 fixture requests.

The two-second wait preserved the pending update pattern on both
bitnesses. Earlier x64 runs also showed the first row complete on
arrival. The reference condition that selects between the pending and
complete first-entry states remains open. The guest was restored to the
pre-install snapshot and the temporary HTTP peer was stopped.
[Subscription wait comparison and lab recovery](reference-fast-first-subscription.json)

## First fast response with controlled response timing

The approved V7.6.4.508 rerun compared three conditions, with two runs
per bitness and condition. The first response body was 27 bytes in all
12 runs. The `head-first` profile delayed the peer's first response
headers by 150 ms. The `hold-first` profile kept the WinINet request
handle open for 800 ms after EOF. The fixture retained the 3 s completion
window and the 7 s extended observation after the actor returned. The
peer recorded elapsed time from receipt to queueing the headers. The
guest recorded the WinINet and callback timestamps on its own clock.

| First response condition | x86 complete on `OnNewEntry` | x64 complete on `OnNewEntry` |
| --- | ---: | ---: |
| Immediate response | 0 of 2 | 1 of 2 |
| Headers delayed 150 ms | 2 of 2 | 2 of 2 |
| Immediate response with handle held after EOF | 0 of 2 | 1 of 2 |

The peer queued the delayed headers at 150.19–150.96 ms. The guest saw
those headers 182.02–187.72 ms after starting the request. All four
first callbacks already reported completion. The two x86 immediate
controls reached headers in 39.84 and 48.26 ms and both arrived pending
in the first callback.

The x64 handle-retention trials reached headers in 36.87 and 36.78 ms and
closed the handle 810.88 and 811.01 ms after EOF. The first callback
arrived before handle close in both trials, with one complete and one
pending result. An earlier successful x64 27-byte trial reached headers
in 513.89 ms and reported completion in its first callback 346.94 ms
after EOF. The earlier x64 subscription run with a 402.42 ms wait for
headers produced a pending first callback 359.06 ms after EOF. These
observations leave the vendor's internal state transition open even
though the 150 ms peer delay reproduced the complete state on both
bitnesses in this fixture.

All 48 retained rows reopened as complete and the peer handled all 72
expected HTTP 200 requests, including controls. No run delivered a
separate completed update for the first response. The guest returned to
the pre-install snapshot and the temporary peer stopped.
[Host and guest timing receipt](reference-fast-first-timing.json)

[Remaining acceptance cases](remaining.json)

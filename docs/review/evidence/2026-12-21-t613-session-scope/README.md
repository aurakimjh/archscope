# T-613 Windows service and logon-session scope

The existing VirtualBox Windows 11 LTSC guest ran the amd64 and 386 production
builds from `76b33a6a25d6566458ee29ddf668d69ac03e2181`. The desktop
controller and executable hashes identified the builds. Secure Boot was
enabled. There was one host-only IPv4 adapter and zero default routes. The
only synthetic HTTP destination was the owned host peer on port 80. Capture
body retention was disabled.

## SCM HTTP client

The Service Control Manager launched the dedicated fixture under LocalService.
Windows confirmed the SCM PID, process start time and session 0. The primary
interactive fixture ran in session 1. Both clients sent direct HTTP requests
without an explicit proxy.

| Scope | Successful HTTP requests per build | Captured per build |
| --- | ---: | --- |
| All sessions | 4 | 2 service and 2 primary interactive |
| Current session | 4 | 2 primary interactive |
| Selected service process | 4 | 2 service |

Each client also passed one baseline request before capture. The host peer
independently received all 14 expected requests per build once. Each capture
had zero reported drops. The recorded PID, creation time and Windows session
matched the independently measured client identity. A stale service start
time was refused. Each export reopened with the expected selection and its
attribution fields matched the controller and the committed store rows.
See the [amd64 receipt](service-amd64.json) and [386 receipt](service-386.json).

The first amd64 run passed the all-sessions case. Its service fixture then
exited before acknowledging a request for the next scope. The Windows service
specific exit code was 1 and the fixture's old mailbox still held the command.
The retry uses unique command filenames, persistent client error records and
separate runner diagnostics. Both builds passed the three-scope matrix with
the same production executable hashes and acceptance checks.
[Fixture receipt and contract hashes](service-fixture.json).

The [client](scope-client.go) can be built from the engine module using the
Windows Go toolchain. The [host peer](host-only-peer.mjs) takes a scratch log
path. The [guest matrix](scope-matrix.mjs) takes the fixture phase, application
architecture and a unique 12-character hexadecimal attempt ID. It reads the
build manifest and uses the isolated guest fixture directory created by the
administrator. The temporary inbound rule covers the test executable, relay
port, IPv4 peer and host-only interface. The receipts record its removal.

## Second interactive logon session

A standard local user signed in to the guest console in Windows session 2.
The primary account stayed signed in and disconnected in session 1. The
guest's administrator verified that the interactive-task client matched the
second user's Windows SID, session and fixture executable. The SCM client
continued running as LocalService in session 0.

| Scope | Successful HTTP requests per build | Captured per build |
| --- | ---: | --- |
| All sessions | 6 | 2 service, 2 primary, and 2 second-session |
| Current session | 6 | 2 primary |
| Selected service process | 6 | 2 service |
| Selected second-session process | 6 | 2 second-session |

The host peer independently received the 24 requests and three baseline
requests once per build. The excluded requests reached the peer. The recorded
rows matched the exact PID, creation time and Windows session. All four
captures on each build reported zero drops. The committed and reopened rows
matched the attribution check and retained their selection.
[amd64](logon-scope-amd64.json) · [386](logon-scope-386.json)

The worker removed both dedicated SCM services, scheduled tasks, the temporary
local user and peer rules. The host peer stopped, its guest virtual NIC was
disconnected, and Windows shut down normally. [Guest receipt](guest-scope.json)

The [remaining inventory](remaining.json) records the two verified client
types against PROCESS-01 and COVERAGE-01. T-613 stays PENDING with all 16
contract cases PARTIAL. The full original-client comparison and remaining
application coverage still require evidence.

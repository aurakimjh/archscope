# T-613 isolated Windows guest verification

## Guest provisioning

The dedicated VirtualBox 7.2.6 guest booted Windows 11 Enterprise LTSC 2024
Evaluation x64, build 26100.1742. The Microsoft Evaluation Center ISO matched
the independently cataloged SHA-256 for the English x64 LTSC evaluation image.
The VM uses four virtual CPUs, 8 GiB RAM, an 80 GiB dynamic boot disk,
UEFI Secure Boot, and a virtual TPM 2.0. The unattended template retained the
normal hardware checks. Windows reported Secure Boot enabled. Guest Additions
7.2.6 authenticated the local test account after a normal restart. Clipboard,
drag-and-drop and networking were disabled during Windows setup.
[Microsoft Evaluation Center](https://www.microsoft.com/en-us/evalcenter/download-windows-11-enterprise),
[ISO digest catalog](https://github.com/rgl/windows-vagrant/blob/master/windows-evaluation-isos.json),
[Oracle VirtualBox guest setup](https://docs.oracle.com/en/virtualization/virtualbox/7.2/user/create-vm.html).

The host lab directory contains the ISO and a separate 1 GiB virtual data
disk for the exhaustion case. The build `2150f813` Windows amd64 and 386
production executables match the prior published hashes. Testing the 386
build on this x64 guest exercises the native Windows compatibility layer.
The guest remains in offline evaluation mode. [Provisioning receipt](provision.json).

## Abrupt guest power loss

The hypervisor cut power to the running Windows guest separately with each
production binary. The body-disabled explicit proxy used the isolated HTTP
fixture. The operator-side cut was armed only after 12 fixture rows had committed
and while the capture was still running. Each reboot used the same persistent
virtual boot disk. Windows recorded events 41 and 6008 after both boots.

All 12 baseline IDs and their committed bytes survived on each architecture.
The amd64 capture reopened 12 rows. The 386 capture reopened 13, including one
more request committed after arming. Every reopened row matched its rolling
record and the original selection survived. The amd64 restart required
re-registering the fixture's scheduled task before launching the recovery app.
The test establishes recovery from abrupt virtual power loss with this guest
storage configuration. [Power-off, boot, and independent readback receipts](power-loss.json).

## Windows NTFS volume exhaustion

The separate 1 GiB data disk was initialized as NTFS in an isolated image build
and attached to the Windows guest. Windows mounted the 1,071,640,576-byte volume
as a secondary data volume. The capture store was on that volume and the
desktop profile remained on the guest boot volume. Both production binaries
committed 12 baseline requests. A bounded fixture file consumed the remaining
space until Windows reported zero available bytes and refused further writes
with `ENOSPC`.

The next captured request hit the original 512 MiB reserve check. Both captures
stopped in the recoverable state with 13 captured and 12 persisted. Removing the
owned filler restored space. All 12 earlier rows kept their bytes and IDs and
reopened with their selected request. Each subsequent capture finalized four
new rows. The first readiness probe exposed a rounded Windows disk geometry
value. The test guard was corrected to accept that geometry while retaining
the exact attached VDI size and the separate Windows volume checks. Product
code and the reserve were unchanged. [Native exhaustion and comparisons](disk-exhaustion.json).

## Windows service interruption

The Windows System log recorded event 1074 from `wlms.exe` with a license
expiry message during preparation. After the next boot, Windows PowerShell
consent started the elevated test worker. Secure Boot and TPM 2.0 remained enabled.

Both application builds captured through the explicit proxy while the guest NIC
was disconnected. The Windows Service Control Manager stopped the dedicated
loopback HTTP fixture. The client received HTTP 502 and ArchScope saved a failed
exchange with no upstream status. Restarting the service returned HTTP 200 in the
same capture session. Both architectures kept all 12 baseline rows byte for byte,
reopened the selected request, and independently matched all 14 retained rows to
the portable session. This case checks failure of a Windows service acting as the
HTTP origin. [Service receipts](service-interruption.json).

## WinDivert reach and firewall diagnosis

The VM restarted with one disconnected virtual NIC so the service can be
tested offline and the driver can then use the host-only adapter without a
second reboot. The host-only HTTP peer passed its host-side health check. The
Windows build wrapper ran the capture session, store, session file, and
transparent adapter packages on amd64 and 386, including verification of the
pinned WinDivert 2.2.2-A files. The guest reached the host-only HTTP peer with
no IPv4 or IPv6 default route. The amd64 production app started the transparent
backend, then the first new direct request timed out. A repeat with packet
metadata tracing matched all three reflected SYN attempts on the same TCP
tuple to incoming Windows Filtering Platform blocks from `TCP Query User`.
WinDivert accepted the reinjections and the relay did not accept the TCP
connection. [Diagnostic receipt](windivert-diagnostics.json).
[Microsoft WFP filter-origin documentation](https://learn.microsoft.com/windows/security/operating-system-security/network-security/windows-firewall/filter-origin-documentation).

## WinDivert startup and receive recovery

The original 386 production build intermittently failed to reopen the driver
immediately after restoring its start mode. Windows returned the duplicate WFP
object error. `4a87ce83` adds a bounded, cancellable retry for
`FWP_E_ALREADY_EXISTS`. The disabled-driver error still returns immediately.
Both fixed production builds refused capture while the driver was disabled and
started after restoring its demand-start setting. The guest reported
`STOP_PENDING` while the app still held its WinDivert handle.

An opt-in native driver test shut down the adapter's own receive handle using
the WinDivert API. The adapter propagated `ERROR_NO_DATA`, released the handle,
and then started and stopped a fresh adapter on both architectures. The
driver lifecycle tests used the original guest firewall policy.
[Driver startup and receive receipts](windivert-startup-recovery.json).
[Microsoft WFP error codes](https://learn.microsoft.com/windows/win32/fwp/wfp-error-codes) and
[WinDivert receive shutdown](https://reqrypt.org/windivert-doc.html#divert_shutdown).

## Direct WinDivert capture through recovery

The approved temporary inbound rule covered the isolated guest adapter, its
IPv4 address, the single host-only peer, TCP, and the exact copied production
executable. The test added the rule before launching each application and
read back the exact relay port before sending requests. This followed an
initial 386 attempt where Windows created a block rule before the relay could
be authorized. Existing block rules stayed in place. Each final run removed
its test rule and verified zero matching rules in the active store.

Both fixed builds captured six direct HTTP 200 requests with confirmed PID and
process start-time attribution. Windows reported `STOP_PENDING` while the
running app held the driver handle. Closing the capture let the driver stop.
The app refused a new capture while the driver was disabled. After restoring
demand-start, both architectures finalized four new confirmed HTTP 200 rows.
All six baseline rows kept their committed bytes and reopened with their
selected request. The independent comparison matched all exported fields
under the existing readback policy. [Direct capture receipts](windivert-interruption.json).

The host-only HTTP peer and the guest test worker stopped. The virtual NIC was
disconnected, the guest display timeout returned to five minutes, and Windows
shut down normally.

T-613 remains `PENDING` under the original contract. [Remaining cases](remaining.json).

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

## Outstanding fault cases

The Windows System log recorded event 1074 from `wlms.exe` with a license
expiry message. The guest was powered off at the next check and had no running
elevated fixture or registered test service. Ordinary Guest Additions commands
use a filtered token. The guest desktop shortcut **Start T-613 recovery checks**
reopens the Windows PowerShell consent prompt on demand. Both service runs
are queued for the elevated worker.

The VM restarted with one disconnected virtual NIC so the service can be
tested offline and the driver can then use the host-only adapter without a
second reboot. The host-only HTTP peer passed its host-side health check. The
Windows build wrapper ran the capture session, store, session file, and
transparent adapter packages on amd64 and 386, including verification of the
pinned WinDivert 2.2.2-A files. Actual Windows service and driver interruption
remain `NOT_RUN` pending consent in the guest. T-613 remains `PENDING` under
the original contract. [Remaining cases](remaining.json).

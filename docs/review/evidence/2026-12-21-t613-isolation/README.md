# T-613 isolated Windows fault environment preflight

VirtualBox 7.2.6 started a new headless VM with no storage or network adapter.
The probe powered off and unregistered that empty VM. The current account had
no registered guests or media, and the checked workspace and download locations
had no Windows installer. This establishes that the local VirtualBox hypervisor
can start a guest. A Windows installation and its configured devices still
need their own check. [Environment receipt](environment.json).

The current account was denied access to Hyper-V management. Its CIM view showed
only the hosting system. Windows Sandbox was disabled. The active Docker daemon
was Linux and the configured Windows Docker context failed its version request.
The visible mounted Windows disks were physical drives. Windows Sandbox setup
and the documented Disk Management procedure for attaching a VHD require
privileged access. [Windows Sandbox setup](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install/),
[Windows virtual disk prerequisites](https://learn.microsoft.com/en-us/windows-server/storage/disk-management/manage-virtual-hard-disks).

Seven existing Windows store, session and driver fingerprint tests passed on
each architecture. The first pass skipped the optional official package
check. The 2.2.2-A release archive then matched the existing pinned SHA-256,
and both architectures passed the official binary checks on retry without
loading or installing a driver. The package stays in private scratch storage.
[Official release](https://github.com/basil00/WinDivert/releases/tag/v2.2.2).

| Remaining case | Status | Required environment |
|---|---|---|
| Windows volume exhaustion | `NOT_RUN` | Disposable Windows data volume with measured free space and a capture store on that volume. Preserve the existing 512 MiB reserve and distinguish reserve refusal from actual exhaustion. |
| Power loss | `NOT_RUN` | A dedicated Windows guest whose capture volume survives abrupt guest power-off and can be reopened in that same guest. A VM run can establish guest recovery within its storage configuration. |
| Windows service interruption | `NOT_RUN` | A Windows guest with a dedicated fixture service and a supported isolated traffic path. |
| Driver interruption | `NOT_RUN` | A Windows guest with authorized driver access, the pinned driver and an isolated peer for the supported non-loopback capture path. |

T-613 remains `PENDING`. The original criteria and earlier scoped storage,
restart and pressure results still apply.
[Previous Windows receipts](../2026-12-21-t613-pressure-recovery/README.md).

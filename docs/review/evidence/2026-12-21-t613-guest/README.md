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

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
connection point from both x86 and x64 early-bound clients while idle. The
isolated installer matched the published package hash and the certificate on
the installed reference. Windows cancelled the install request. The guest
reported zero vendor drivers, installers, and default routes after the
request. The original live callback and foreign-process cookie tests remain
pending. [Original subscription and installation receipt](reference-idle.json) ·
[Windows Package Manager installer manifest](https://github.com/microsoft/winget-pkgs/blob/master/manifests/i/IEInspector/HTTPAnalyzer/7.6.4/IEInspector.HTTPAnalyzer.installer.yaml)

[Remaining acceptance cases](remaining.json)

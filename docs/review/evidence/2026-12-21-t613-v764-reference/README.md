# T-613 V7.6.4 offline COM and export comparison

The installed HTTP Analyzer Stand-alone 7.6.4.508 ran the x86 .NET client
compiled from its own type library. The same typed client source ran against
ArchScope's amd64 and 386 production applications in the existing offline
Windows 11 LTSC VirtualBox guest. The client activated ArchScope's own CLSID.
The guest passed clean per-user registration and removal on each architecture.
The host used the vendor's installed registrations. Its x64 reference client
activation returned `0x8002801D`.

## COM behavior and retained content

The source was the public 16-row native state matrix and a 17-row synthetic
derivative. All observations used offline log loads. The typed client called both the
stand-alone interface and its inherited interface. The loaded rows matched
method, URL, status, completion, error flag, redirect, duration, process label,
media type and available sizes. Retained request and response byte hashes
matched. Ordered duplicate headers matched after removing the optional
whitespace following the colon in the reference API values.

The initial ArchScope build inverted the row IsFiltered flag. Three legacy
size presets also selected different rows because ArchScope used body bytes.
The reference uses the serialized native receive size, including response
headers. The revised size matrix tests exact 299, 300, 301, 51,200, and
102,400-byte boundaries. Both builds matched all 16 supported preset
memberships and flags. Saving with the POST preset active wrote the five
visible rows on the reference and each ArchScope build. V7 applied its cache
origin preset. ArchScope reported the existing missing-evidence error for
that preset. The reference accepted a nonexistent PID during attach. ArchScope
retains its earlier process identity validation.

The COM body getters now expose complete retained UTF-8 bytes from loaded
logs. The native byte array is allocated only when read and ownership passes
to the caller's unlocked VARIANT. The test used both bitnesses and included
zero-length bodies. Live COM enumeration continues to use metadata-only rows.
[Microsoft SAFEARRAY lifetime](https://learn.microsoft.com/en-us/windows/win32/api/oleauto/nf-oleauto-safearrayaccessdata) ·
[Microsoft VARIANT ownership](https://learn.microsoft.com/en-us/windows/win32/api/oleauto/nf-oleauto-variantclear)

The pending native state previously lost an error flag in two rows despite
retaining its pending status. The codec now preserves the observed native
failure flag separately from completion. The native export retained both
observations when reopened in the original.

## Export and reimport

The installed original reopened all 33 rows exported by each ArchScope build.
The native writer regenerated explicit content lengths in the original
16-row case and the comparison checked those byte counts. The existing
independent wire-level run kept the original public file byte-for-byte and
also passed the reference's native re-save and ArchScope reimport of 16 public
and seven derived rows.

The URL lists retained ordering and URLs across the Windows and ArchScope
line endings. Full XML preserved the checked method, URL, status and both
bodies after comparing the body representations. The reference compact XML
retained POST data and omitted the response text. ArchScope compact XML
followed its existing format contract and marked both bodies omitted. The
two products use their own XML schemas.

[Typed comparison receipt](reference-comparison.json) ·
[Independent native codec receipt](codec-interop.json) ·
[Remaining coverage](remaining.json)

## Reproduction

Use TlbImp on the installed `HttpAnalyzerStdV7.exe` with the
`VendorStandalone` namespace. The imported reference depends on the
installer's HTTPAnalyzer type library. Build [VendorProbe.cs](VendorProbe.cs)
for x86 and x64 with the resulting `VendorStandalone.dll`,
`HTTPAnalyzer.dll`, and `System.Web.Extensions.dll`. The reference binaries,
interoperability assemblies and filter preset binaries are local inputs.

Convert the [public state fixture](../../../../apps/engine-native/internal/capture/halog/testdata/reference-v764-states.halog)
to a portable session. Run [the fixture generator](build-filter-fixture.py)
with that projection and an output session path. Convert the generated
session to native HALOG. The generator reproduced the tested synthetic
native fixture hash. For ArchScope, use [the guest runner](run-guest.ps1)
with the pinned desktop binaries and input hashes in the isolated VM. The
[comparator](compare-v764.py) checks locally retained receipts and exports
and writes metadata only. The native Windows wrapper passed the COM, HALOG,
sessionfile, HTTP parser and desktop packages on both architectures.
The reference process exited and the isolated guest shut down normally.

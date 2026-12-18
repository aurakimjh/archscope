# Windows certificate-consent visibility — 2026-12-18

The operator reports that the root-CA warning can appear behind other windows.
The current [CryptoAPI store mutation](https://learn.microsoft.com/en-us/windows/win32/api/wincrypt/nf-wincrypt-certaddcertificatecontexttostore)
has no owner-HWND argument. The backend now locks its calling OS thread during
the operation and watches for a newly created visible `#32770` dialog on that
same thread. Existing windows, hidden windows, non-dialog windows and repeated
presentation are excluded. The watcher stops with the operation or after its
30-second deadline.

The presenter requests normal foreground placement once. If Windows rejects
that request, it flashes the window for attention; it does not force a global
always-on-top state or bypass foreground restrictions. It never sends keys,
clicks a button, dismisses a dialog, modifies its text or disables Windows
security consent. Installation, removal, denial and failure still use the
original CryptoAPI result.

The filtering and prompt-watcher lifecycle tests pass on amd64 and guarded x86;
amd64 vet passes. The Windows callback registry is bounded to synchronous
enumerations and released afterward, avoiding retained Go-pointer callback
state and per-enumeration native callback leaks. Actual operator observation of
the new certificate warning follows separately; no native foreground PASS is
asserted at this checkpoint.

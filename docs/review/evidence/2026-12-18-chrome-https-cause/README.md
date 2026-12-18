# Actual Chrome HTTPS/body capture — 2026-12-18

**Chrome HTTPS capture, readable body, normal-stop recovery and forced-exit
recovery all PASS** in the updated controlled native run.
[Original receipt](native-chrome.json) records the actual installed Chrome,
production x86 build `7a4b8582953ba8a2e497873d567c7c839175e207` and actual verified
SEC-10 body gate. No TLS exceptions, proxy command-line override, security
policy change, user-profile modification or weakened capture predicate is used.

The verifier adds `--isolated-chrome`: a fresh owned headless Chrome profile,
random loopback debug port with PID/executable/profile/start-time ownership
checks, a baseline HTTP200 page to warm its network process, exact descendant
PID/start selection, cache disabled through CDP, and verified document responses.
`--require-bodies` additionally checks retained text and saved-preview SHA256.
The regular operator/Chrome-launcher mode remains available. Headless browser
DOM/response confirmation is explicit; this is not physical browser UI evidence.

| Observation | Actual result |
|---|---|
| Baseline and restored pages | HTTP200, h2, no disk cache/service worker |
| Tagged Naver request | Confirmed Chrome PID/start, GET200, HTTP/1.1 MITM |
| Headers/timing | 16 request / 10 response headers; 87.651 ms |
| Response body | gzip 35,481 transferred bytes; 256,364 decoded bytes |
| Retained canonical text | inline, 256,309 UTF8 bytes after redaction; saved SHA256 matches |
| Normal stop | Original flags/server/bypass/PAC and no journal in 1,886 ms |
| Forced exit | Same four fields and no journal in 1,487 ms |
| Final cleanup | Owned desktop/Chrome exit; test CA and recovery journal absent |

The 256 KiB capture cap and original 15-second restoration deadline are unchanged.
Original wire bytes, original header ordering and unredacted body identity are
not asserted. The regular-profile historical FAIL remains intact.

## What the routing investigation establishes

Both WinINet and the browser-facing WinHTTP configuration show the active
listener correctly. A separate fresh headless Chrome probe reaches the proxy
with confirmed native TCP-owner attribution. Standard-profile preferences also
contain an extension PAC configuration that can override system proxy routing;
neither that setting nor the extension is changed or published. Earlier plain
CLI navigation probes produce zero observed rows, but lack independent document
navigation confirmation; they do not prove a failed parser or a sole root cause.

The successful retry verifies browser navigation, effective system route,
network-process identity, actual decoded request/body and persisted readback.
This fixes verification ambiguity and establishes working Chrome capture in the
controlled profile. It does not claim every existing-profile extension/PAC or
proxy-ignoring application now follows the Windows route.
[Scoped diagnosis](analysis.json) preserves the negative probes and limits.

Chrome's Windows proxy implementation reads WinHTTP configuration and observes
system changes: [Chromium source](https://chromium.googlesource.com/chromium/src/+/main/net/proxy_resolution/proxy_config_service_win.cc).
The independent reader uses [WinHttpGetIEProxyConfigForCurrentUser](https://learn.microsoft.com/en-us/windows/win32/api/winhttp/nf-winhttp-winhttpgetieproxyconfigforcurrentuser).
T-601 stays REVIEW for its remaining vendor/driver/reach/independent matrix.

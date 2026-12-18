# Additional Windows native WebView2 verification - 2026-12-18

The continuation used the same remote and local source baseline
`e607699e6d6ff0c86f12f27b551d2e760c63e72c` as the
[previous Windows verification](../2026-12-18-windows-sandbox/README.md).
No product source was changed in this continuation.

| Scope | x64 | x86 |
|---|---|---|
| Tagged production executable | PASS (previous build reused) | PASS (fresh build) |
| GC Pause and Heap chart tooltip checks | 9/9 | 9/9 |
| Ribbon keyboard and File screen focus checks | 6/6 | 6/6 |
| Physical Windows input, IME, DPI, native file dialogs | NOT_RUN | NOT_RUN |

The three GC events (Remark 1.2345 ms, Cleanup 0 ms, Full 250 ms) retain
their exact timestamps and durations on Pause and both Heap overlay
settings. The new keyboard checks include ArrowRight, Home, End,
wraparound, Enter opening File, and Escape closing File and restoring
focus. All six observed keydown events in each successful receipt had
`isTrusted=true`; CDP is not physical keyboard or mouse acceptance.
The GC file drop is synthetic and uses a controlled four-line fixture.

- [x64 successful receipt](gc-amd64.json)
- [x86 successful receipt](gc-386.json)
- [x86 initial locale timeout](gc-386-initial.json)
- [x86 incomplete raw-key Enter attempt](gc-386-keyboard-initial.json)
- [build and blocker validation](validation.json)

The x86 first attempt timed out selecting the locale. The next attempt
verified the four focus movements, but a rawKeyDown-only Enter failed to
activate File. On the successful retry, ordinary ribbon buttons navigate
to Settings and GC, and Enter is sent as a CDP keyDown with carriage-return
text, followed by keyUp. The harness asserts the six trusted events,
six focus/navigation observations and all nine tooltips. No product bug
is inferred from the two unsuccessful harness attempts.

## Reproduction

Use the repository's guarded Windows build runner, with frontend assets
built from the baseline, `GOARCH=386` or `GOARCH=amd64`, tags
`production,t581e2e`, and the desktop build commit linker value used
in the prior receipt. Place the executable named
`archscope-cdp-386.exe` or `archscope-cdp-amd64.exe` in a fresh owned
scratch directory, and copy [gc-fixture.txt](gc-fixture.txt) into it as
`gc.log`. From the repository root:

```powershell
node docs/review/evidence/2026-12-18-windows-followup/gc-cdp-check.mjs <fresh-owned-scratch-dir> 386
# Repeat with a separate directory and amd64 executable.
```

The harness connects only to the owned loopback CDP endpoint and writes
`gc-cdp-2.json` beside the binary and fixture. It uses an isolated
controller/profile directory and terminates its owned app. Do not publish
the private scratch profile or controller credentials.

## Unchanged gates

The current managed session denies Win32_Process sampling; the native
desktop helper failed initialization (usable CODEX_CLI_PATH required).
The fallback desktop inventory was not usable. Real Chrome HTTPS
capture and proxy restoration, physical file drag/drop, native Save,
IME and OS-DPI, T-611/T-613, COM registration, driver and installer
acceptance therefore remain open. No CA install or proxy change was
attempted. The existing 4 MiB/cycle budget and historical body-rich
FAILs are unchanged. No numbered task was closed.

Git fetch and add failed to write `.git/FETCH_HEAD` and
`.git/index.lock`. A new GitHub create-blob attempt returned 403
Resource not accessible by integration. The two prior test-runner
changes, work status and both evidence directories are local only;
no commit or push was performed.

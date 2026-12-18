# Remaining Windows gates: rerun and operator handoff — 2026-12-18

Working-tree verification on baseline `e607699e6d6ff0c86f12f27b551d2e760c63e72c`.
The previous multi-process and CA UI validation is retained; these are fresh
checks and diagnostic improvements, not a promotion of previously failed
acceptance gates.

## Actual managed Windows runs

| Ordered task | amd64 | 386 | Verdict/scope |
|---|---|---|---|
| T-601 native TCP attribution | Access denied | Access denied | Real opt-in owner table test fails closed with GetExtendedTcpTable IPv4 access denied |
| T-601/T-611 Stand-alone fixture | FAIL | FAIL | Both origin responses exact; observed 2, dropped 2, captured/persisted 0. No successful PID attribution or retained exchange qualification |
| T-601 desktop metadata fixture | 7 UI checks before capture row timeout | 7 UI checks before capture row timeout | Both selected fixtures and loopback listener appear; no recorded first request |
| T-613 body-required desktop | NOT_RUN_SEC10_UNAVAILABLE | NOT_RUN_SEC10_UNAVAILABLE | Body gate unavailable; no policy override |
| T-627/T-663/T-664 latest-source native ribbon | 3/3 PASS | 3/3 PASS | 5 locales, 3 themes; renderer zoom and OS scale 100% only |
| T-611 native capture Go packages | 24 PASS / 1 FAIL | 24 PASS / 1 FAIL | COM registration/remoting tests fail with registry access denied |
| T-613 body-rich memory | NOT_RUN | NOT_RUN | Native CIM process snapshot denied. Zero cycles; no app/large test files launched |

Node regressions: **111/111 PASS**, including eight additional cases for
fixture diagnostics, memory preflight and operator-plan boundaries.
The real opt-in TCP lookup test and the two Stand-alone fixture runs explain
why the managed-environment results cannot qualify selected-process traffic.
The zero unattributed counter is not evidence of correct attribution:
scope admission can reject a transaction before unattributed accounting.
No fallback weakens PID/start-time admission.

The current renderer and previous multi-selection native 14/14 checks per
architecture are separate from the metadata capture failure. The latest
ordinary Chrome/system-proxy receipt detected Chrome, but the operator
cancelled CA setup; all three cases are NOT_RUN, no cleanup error was
reported. Do not mark actual HTTPS, normal stop restoration, or forced
restoration PASS.

## Changes to verification tooling

- Stand-alone fixture now verifies exact loopback target URL, method/status,
  origin responses, finalized state and counters, and records only bounded
  non-sensitive diagnostic counts on failure.
- Desktop fixture distinguishes explicit metadata-only checks from required
  body capture; absence of SEC-10 eligibility is reported separately, not
  silently downgraded.
- Offline import memory runner checks the mandatory process snapshot
  capability before creating its 108 synthetic files or launching the app.
  The original 28 warmup / 8 measured cycles and delta/slope budgets are
  unchanged. Earlier body-rich memory failures remain unresolved.
- Ordinary operator runner supplies a nine-step plan using owned instances,
  with explicit opt-in to proxy/CA and the long memory screens. It never
  registers a driver, changes dump policy, installs a release package, or
  treats subprocess exit code alone as acceptance. On a nonzero system
  proxy verifier exit, it stops for cleanup inspection; rerun memory alone
  (omit `--include-proxy`) when safe. Plan and safety regressions pass.

In ordinary interactive PowerShell, run from the repository root with the
current production-only x64/guarded x86 and optionally the corresponding
CDP binaries. Use `--plan-only` to inspect without executing. The
`--include-proxy` option requires Chrome and interactive temporary CA
consent; `--include-memory` requires two ~15-minute 36-cycle runs and
closing each owned app after its final receipt. These are explicit options,
not automatic system changes. The ordinary combined run is not yet observed.

Physical DPI/keyboard/IME/drag, original/Office/vendor reference interop,
isolated driver/installer/fault testing and independent review require
separate environments or operator participation.

## Publication

GitHub remote main is still identical to the baseline. Managed shell Git
network resolution is denied; GitHub API blob creation for an actual
changed file returned 403 (Resource not accessible by integration).
Explicit targeted local staging also failed: `.git/index.lock` permission
denied, so neither commit nor push was run.
Local source modifications and sanitized evidence are retained. No commit
or push is claimed. Scratch binaries, private controller data and raw
operator output directories must not be staged.

See [validation.json](validation.json). Task counts remain 243 DONE /
5 REVIEW / 1 PENDING / 2 TODO.

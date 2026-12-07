# ArchScope desktop app

The active Wails 3.1.0 native desktop application, backed by the unified
[Go engine](../../README.md) and a React/TypeScript frontend. This directory
contains the desktop services, frontend, platform builds and packaging assets.

The app provides 12 analysis screens, Analysis Workspace, seven downstream
workspace tools and Settings. Workflows include profiles and drilldown,
logs/GC/JFR/thread dumps, traces, browser/HTTP analysis, saved cases and
compatible baseline comparisons, evidence queries, charts and reports.
System and GPU evidence imports retain their documented qualification limits.

- [Solution overview](../../../../docs/en/SOLUTION_OVERVIEW.md) · [솔루션 소개](../../../../docs/ko/SOLUTION_OVERVIEW.md)
- [User manual](../../../../docs/en/USER_GUIDE.md) · [사용자 매뉴얼](../../../../docs/ko/USER_GUIDE.md)
- [Native setup and CLI](../../../../docs/en/NATIVE_APP.md)
- [RC2 scope and remaining qualification](../../../../docs/en/releases/v0.4.0-rc.2.md)

## Development

Prepare the Go toolchain pinned in [go.mod](../../go.mod), Node.js 22/npm,
Wails CLI 3.1.0, Task and the native platform prerequisites in the setup guide.
From the repository root:

```bash
bash scripts/dev-desktop.sh
```

Windows PowerShell: `./scripts/dev-desktop.ps1`.
The script runs `task dev` here. Vite supplies assets to the native Wails
window; opening its URL as a standalone browser app does not initialize the UI.

From this app directory, package for the host platform with:

```bash
task package
```

See [PACKAGING.md](PACKAGING.md) for installers, platform libraries and signing,
and the [engine README](../../README.md) for tests and the Windows SDK-patched
x86 test runner.

## Desktop behavior

- Hideable ribbon with saved expanded/tab-only/hidden modes and shared command routing.
- English, Korean, Japanese, Simplified Chinese and Traditional Chinese UI;
  manuals remain in English and Korean.
- Light/dark/system themes, recent files, parser diagnostics and cancellable
  asynchronous analysis paths.
- Local file analysis, case storage and exports. Windows capture, Request
  Builder and localhost Ollama are explicit optional operations and are denied
  in offline session mode.

See the [ribbon/language guide](../../../../docs/en/DESKTOP_RIBBON_AND_LANGUAGES.md)
for controls and qualification. Independent language review, physical input and
full OS-DPI acceptance remain separate from translation coverage and builds.

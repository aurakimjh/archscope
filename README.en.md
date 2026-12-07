# ArchScope

**Local-first incident and performance analysis, from evidence to reports.**

[한국어](README.ko.md) · [Repository home](README.md)

ArchScope is a native desktop analysis workspace for developers, operators,
application architects, technical architects and database specialists. It brings
locally collected logs, profiles, dumps, traces, metrics and system/GPU evidence
into investigations with charts, drilldown, saved cases and report exports.

Use it to understand an expensive call path, inspect repeated thread stacks,
relate GC pauses to request latency, compare a compatible before/after baseline,
or prepare evidence for an architecture or performance review. Read the
[solution overview](docs/en/SOLUTION_OVERVIEW.md) for use cases and boundaries.

## Get started

The repository identifies **v0.4.0-rc.2** as its current controlled-evaluation
candidate. See the [release notes](docs/en/releases/v0.4.0-rc.2.md) and
[downloads](https://github.com/aurakimjh/archscope/releases/tag/v0.4.0-rc.2).
The existing RC2 release was refreshed with JVM input and GC tooltip fixes;
version text alone does not distinguish the initial and refreshed builds.

| RC2 package | Required platform runtime |
| --- | --- |
| macOS Apple Silicon arm64, macOS 12+ | System WebKit |
| Windows x64 | WebView2; the standard installer may bootstrap it if absent |
| Linux x64 | GTK4 and WebKitGTK 6 |

Release notes cover checksums, signing, installation and remaining qualification.
Windows x86 test coverage does not imply an x86 installer is distributed.

For a first analysis, open **Access log**, select
[`examples/access-logs/sample-nginx-access.log`](examples/access-logs/sample-nginx-access.log),
choose nginx and run analysis. Check diagnostics before reading latency/status
charts. Find the result in **Analysis Workspace**, then save HTML or JSON from
**Export Center**. Continue with the [user manual](docs/en/USER_GUIDE.md).

## Capabilities

| Area | Supported workflows |
| --- | --- |
| Logs and requests | Access/edge/server logs, exceptions, OpenTelemetry logs, trace imports, database slow-query/plan, broker and platform/cloud evidence |
| Profiles and runtimes | CPU/wall/lock profiles, flamegraphs and drilldown; async-profiler/Arthas HTML, pprof, py-spy, Speedscope and other documented exports; GC/JFR/native memory; multi-runtime and repeated Java thread dumps |
| Browser and HTTP | Chrome Performance/V8 CPU, Lighthouse JSON, HAR and supported session files; Windows opt-in explicit-proxy HTTP/1.x capture, inspectors, session comparison and Request Builder |
| System and AI evidence | Metric history, supported perf and constrained BPF exports, runtime/DB/socket, benchmark/crash, LLM/serving evidence and CPU/GPU execution intervals |
| Investigation | Durable cases, evidence search, verified baseline binding and compatible comparisons; Incident Timeline, SLO/Golden Signals, Service Flow and Evidence Board |
| Reports | JSON, CSV, HTML, PowerPoint, report diff, chart/image exports, evidence packs, report-pack ZIP and evidence-backed architecture-document drafts |
| Desktop | Hideable ribbon, light/dark/system themes, recent files and English, Korean, Japanese, Simplified Chinese and Traditional Chinese UI |

The [importer support matrix](docs/en/IMPORTER_SUPPORT_MATRIX.md) defines exact
formats, versions, semantics and bounds. General system/GPU workflows import
previously collected evidence. CUDA/NCCL runtime qualification and vLLM-specific
aliases remain gated; a sample fixture does not qualify a producer. ArchScope
has no Java heap-dump (`.hprof`) analysis engine.

## Local data and optional connections

Input parsing, analysis, case storage and report generation run locally.
Optional AI interpretation is off by default, accepts only localhost Ollama
and validates evidence references after redaction. Windows capture and Request
Builder are explicit operations; Request Builder sends to the chosen target.
[Offline session mode](docs/en/OFFLINE_PACKS.md) denies capture, Request Builder,
Ollama and automation control. Prepare required runtimes and tools before
entering an offline environment.

Cases and exports can still contain sensitive evidence. Review files before
sharing; local execution does not make their contents anonymous.

## Development

The active code is `apps/engine-native/`: a Go engine and Cobra CLI with a
Wails 3.1.0 desktop app and React/TypeScript frontend. Go requirements are pinned
in [go.mod](apps/engine-native/go.mod); CI uses Node.js 22. Install Wails CLI
3.1.0, Task and the [native platform prerequisites](docs/en/NATIVE_APP.md), then
run from the repository root:

```bash
bash scripts/dev-desktop.sh
```

Windows PowerShell: `./scripts/dev-desktop.ps1`.
The development entry point opens a native Wails window. Vite serves its assets;
opening Vite in a browser does not initialize the product UI.

See the [engine README](apps/engine-native/README.md) for build/test commands and
Windows x86 test requirements, and [native app guide](docs/en/NATIVE_APP.md)
for CLI and packaging. Retired Python/FastAPI/browser sources under `archive/`
are reference-only.

## Documentation and status

- [Solution overview](docs/en/SOLUTION_OVERVIEW.md)
- [User manual](docs/en/USER_GUIDE.md) — screen-by-screen procedures and investigations
- [Documentation index](docs/en/README.md) — feature guides and engineering references
- [Architecture](docs/en/ARCHITECTURE.md) · [Data model](docs/en/DATA_MODEL.md)
- [Changelog](CHANGELOG.md) · [Execution status](work_status.md)

RC2 leaves Windows reference/body/memory, native UI/IME/DPI/language review,
CUDA/NCCL and natural memory-pressure acceptance scopes open as recorded in
the release notes and tracker. Implementation and local test results do not
close those gates.

[MIT License](LICENSE)

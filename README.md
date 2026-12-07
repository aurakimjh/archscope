# ArchScope

**Local-first incident and performance analysis, from evidence to reports.**

[한국어](README.ko.md) · [English](README.en.md) · [Solution overview](docs/en/SOLUTION_OVERVIEW.md) · [User manual](docs/en/USER_GUIDE.md)

ArchScope helps developers, operators, application architects, TA and DBA teams
investigate slow services and failures using locally collected logs, profiles,
thread dumps, traces, metrics and system/GPU evidence. Analyze inputs, drill into
observations, save an investigation as a case, compare compatible baselines and
prepare charts and reports in one native desktop workspace.

The active implementation is **Go + Wails 3.1.0**, with a React/TypeScript UI
and a headless Go CLI. The former Python/FastAPI/browser implementation is
archived for reference.

## Start here

The repository's current candidate is **v0.4.0-rc.2**, for controlled evaluation.
Read the [release scope and remaining qualification](docs/en/releases/v0.4.0-rc.2.md)
before choosing a build from [GitHub Releases](https://github.com/aurakimjh/archscope/releases/tag/v0.4.0-rc.2).
RC2 packages target macOS Apple Silicon, Windows x64 and Linux x64; installation,
platform runtimes and signing details are in the release notes.

1. Launch the desktop app and open **Access log**.
2. Analyze [`sample-nginx-access.log`](examples/access-logs/sample-nginx-access.log).
3. Inspect parser diagnostics, latency, status codes and URL tables.
4. Find the result in **Analysis Workspace** and export HTML or JSON with **Export Center**.

Follow the [user manual](docs/en/USER_GUIDE.md) for saving cases, selecting
baselines and investigating specific symptoms.

## What you can investigate

| Area | Evidence and workflow |
| --- | --- |
| Requests and failures | Access/edge and server logs, exceptions, traces, database/broker and platform evidence |
| Execution and waiting | CPU/wall/lock profiles, flamegraphs, drilldown, GC/JFR and multi-runtime thread dumps |
| Browser and HTTP | Chrome/V8 CPU profiles, Lighthouse JSON, HAR/session analysis and opt-in Windows live HTTP capture |
| Systems and AI workloads | Metric history, supported perf/BPF exports, runtime/DB/socket evidence, LLM/serving signals and CPU/GPU intervals |
| Investigation and reporting | Saved cases, search, compatible baseline comparison, timelines, service flow, evidence boards, JSON/CSV/HTML/PPTX and report packs |

Exact producer/version support and limits are documented in the
[importer support matrix](docs/en/IMPORTER_SUPPORT_MATRIX.md). GPU execution,
vLLM aliases and Windows capture/reference qualification remain individually
scoped; this candidate does not establish universal production acceptance.

## Develop

From the repository root, with Go as pinned in
[`go.mod`](apps/engine-native/go.mod), Node.js 22/npm, Wails CLI 3.1.0, Task and
[platform prerequisites](docs/en/NATIVE_APP.md) installed:

```bash
# macOS / Linux: launch the native development window
bash scripts/dev-desktop.sh
```

On Windows, use `./scripts/dev-desktop.ps1` in PowerShell.
For build, test, packaging and CLI commands, see the
[native app guide](docs/en/NATIVE_APP.md) and [engine README](apps/engine-native/README.md).

## Local data and optional connections

File parsing, analysis, case storage and report generation run locally without
uploading inputs to a hosted analysis service. Windows live capture, Request
Builder and localhost Ollama interpretation are explicit optional operations;
Request Builder sends requests to the selected target. The separate
[offline session mode](docs/en/OFFLINE_PACKS.md) disables those operations.

## Documentation and source

- [English documentation](docs/en/README.md) · [한국어 문서](docs/ko/README.md)
- [Solution overview](docs/en/SOLUTION_OVERVIEW.md) · [솔루션 소개](docs/ko/SOLUTION_OVERVIEW.md)
- [Architecture](docs/en/ARCHITECTURE.md) · [아키텍처](docs/ko/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md) · [Execution status and acceptance gates](work_status.md)
- `apps/engine-native/` — active engine, CLI and desktop app
- `docs/{en,ko}/` — current guides and design references
- `examples/` — sample inputs; `scripts/` — development and verification tools
- `archive/` — retired implementations and historical material

## License

[MIT](LICENSE)

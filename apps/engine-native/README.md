# ArchScope engine and desktop

This is the active Go module for ArchScope: evidence parsing and analysis,
profiling, durable cases, queries, exports, the headless Cobra CLI and the
Wails 3.1.0 desktop app with a React/TypeScript frontend.

For product information, read the [solution overview](../../docs/en/SOLUTION_OVERVIEW.md)
or [솔루션 소개](../../docs/ko/SOLUTION_OVERVIEW.md). The
[importer matrix](../../docs/en/IMPORTER_SUPPORT_MATRIX.md) defines supported
formats and producer qualifications. The repository candidate is
[v0.4.0-rc.2](../../docs/en/releases/v0.4.0-rc.2.md), with open acceptance gates.

## Layout

```text
apps/engine-native/
  api/                         Desktop services
  cmd/archscope-engine/         Headless Cobra CLI
  cmd/archscope-app/            Wails desktop + React/TypeScript frontend
  internal/
    ingestion/                 Importer catalog and bounded ingestion
    parsers/                   Evidence parsing
    analyzers/                 Analysis and derived findings
    analysis/                  Shared analysis services and queries
    models/                    Common AnalysisResult envelope
    profiler/                  Specialized profiler core
    threaddump/                Multi-runtime dump registry/plugins
    cases/                     Durable local investigations
    exporters/                 JSON, CSV, HTML, PPTX and report diff
    aiinterpretation/          Optional evidence-bound localhost AI
    distribution/              Offline resources and session policy
```

## Build and test

Go requirements and toolchain are pinned in [go.mod](go.mod). CI uses Node.js 22.
Desktop builds also need platform native libraries; see the
[native app guide](../../docs/en/NATIVE_APP.md).
From the repository root:

```bash
cd apps/engine-native
# Build the frontend before compiling its desktop embed.
(cd cmd/archscope-app/frontend && npm ci && npm run build)
go test ./...
go build ./cmd/archscope-engine ./cmd/archscope-app
```

On Windows, use the shared test runner instead of the direct test command.
It applies the same hash-verified temporary Wails SDK patches as the production
build for x86, without changing the module cache or dependency pins:

```powershell
# From apps/engine-native; use amd64 or 386.
$env:GOARCH = '386'
node cmd/archscope-app/build/windows/test.mjs -count=1 ./...
```

From the app directory, `task windows:test ARCH=386 -- -count=1 .` tests the
desktop package. Byte-hashed embedded catalog/case contracts use LF checkout
via `.gitattributes`. Refresh those contracts to LF in older checkouts before
building; runtime hash validation remains active.

## Run and package

Install Wails CLI 3.1.0 and Task on PATH:

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

From the repository root, launch development with
`bash scripts/dev-desktop.sh` on macOS/Linux or `./scripts/dev-desktop.ps1`
in Windows PowerShell. These open the native window with Wails IPC.

For host-platform packaging, from the repository root:

```bash
cd apps/engine-native/cmd/archscope-app
task package
```

See [platform packaging](cmd/archscope-app/PACKAGING.md) for installer commands,
SDK requirements and signing. Historical binary sizes and audit snapshots are
not current acceptance evidence.

## Headless CLI

From `apps/engine-native`:

```bash
go run ./cmd/archscope-engine --help
go run ./cmd/archscope-engine profiler analyze-collapsed \
  --in ../../examples/profiler/sample-wall.collapsed \
  --out /tmp/archscope-profile.json
```

`internal/models.AnalysisResult` remains the shared engine/UI contract.
The profiler core keeps its specialized `internal/profiler.AnalysisResult`;
legacy profiler commands serialize it directly. Keep parser, analyzer,
exporter and UI responsibilities separate. The former Python/browser code
under `archive/` is reference-only.

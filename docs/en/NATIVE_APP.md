# ArchScope Native App

The native app now lives inside the unified Go engine module:

`apps/engine-native/cmd/archscope-app`

The former native POC module has been folded into
`apps/engine-native/internal/profiler` and the Wails app command tree.

ArchScope ships as a **Wails 3.1.0 native desktop application** on macOS,
Windows and Linux. Start development from the repository root with
`scripts/dev-desktop.sh` (macOS/Linux) or `scripts/dev-desktop.ps1` (Windows).
These launch the native Wails window; Vite only supplies development assets.
Opening the frontend URL in a browser does not initialize the product UI.

Server/Docker hosting, browser preview, Electron shells and mobile targets are
unsupported. The server/mobile build tags fail compilation. Cross-compilation
Docker tooling remains a build tool for native desktop artifacts. WebKit,
WebView2 and WebKitGTK are required native rendering components.

Run `node scripts/verify-desktop-only.mjs --check-server-build` from the root
before packaging. SDK build-asset updates must be reviewed in a temporary
project and ported into the desktop platform files; do not regenerate all
templates over this customized project. Retired Python/browser sources under
`archive/` remain reference-only and are not packaged.

## Build

Repository candidate: [v0.4.0-rc.2](releases/v0.4.0-rc.2.md), for controlled
evaluation. The release notes define distributed architectures, installation,
signing and remaining acceptance; local build targets can differ.

Prepare these dependencies before development:

- Go as pinned in [`go.mod`](../../apps/engine-native/go.mod)
  (`go 1.26.3`, preferred toolchain `go1.26.10`), Node.js 22 and npm.
- Wails CLI **3.1.0** and Task on PATH. Install Task using your platform's package
  manager, for example `brew install go-task` on macOS.
- Native platform development tools and rendering components: WebKit on macOS,
  WebView2 on Windows, GTK4/WebKitGTK 6 on Linux. See
  [platform packaging](../../apps/engine-native/cmd/archscope-app/PACKAGING.md).

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

Launch development from the repository root:

```bash
# macOS / Linux
bash scripts/dev-desktop.sh
```

Windows PowerShell: `./scripts/dev-desktop.ps1`. These scripts install frontend
dependencies when absent and run `task dev` in the app directory.

For a production frontend build and Go checks, from the repository root:

```bash
cd apps/engine-native
(cd cmd/archscope-app/frontend && npm ci && npm run build)
go test ./...
go build ./cmd/archscope-engine ./cmd/archscope-app
```

On Windows, replace direct `go test` with the
[shared Windows test runner](../../apps/engine-native/README.md#build-and-test),
which applies the required temporary SDK patches for x86. An installed desktop
package does not require the development toolchain.

For host-platform packaging, start from the repository root:

```bash
cd apps/engine-native/cmd/archscope-app
task package
```

## Features

The app covers profiles and flamegraph drilldown; access/GC/JFR/exception and
multi-runtime dumps; MSA/traces; Chrome/V8 CPU, Lighthouse and HTTP analysis.
Analysis Workspace supports saved cases, evidence imports/search and compatible
baselines. Downstream tools include Export Center, Report Diff, Chart Studio,
Incident Timeline, SLO/Golden Signals, Service Flow and Evidence Board.

System, metric, runtime, DB/socket, LLM/serving and CPU/GPU imports preserve
source-specific semantics and qualification limits. Windows live HTTP capture
is an explicit collection workflow; body collection is default-off and subject
to security preflight. Offline sessions deny capture, Request Builder and Ollama.

The desktop has a hideable ribbon, light/dark/system themes and English,
Korean, Japanese, Simplified Chinese and Traditional Chinese UI. See:

- [Solution overview](SOLUTION_OVERVIEW.md) for audience, scenarios and boundaries.
- [User manual](USER_GUIDE.md) for screen-by-screen use and case saving.
- [Importer matrix](IMPORTER_SUPPORT_MATRIX.md) for exact supported inputs.
- [Ribbon and languages](DESKTOP_RIBBON_AND_LANGUAGES.md) for controls and acceptance scope.

## CLI

Unified engine CLI:

```bash
cd apps/engine-native
go run ./cmd/archscope-engine profiler analyze-collapsed \
  --in ../../examples/profiler/sample-wall.collapsed \
  --out result.json
```

Recent evidence workflows:

```bash
go run ./cmd/archscope-engine trace import \
  --in ../../examples/traces/sample-otlp-traces.jsonl \
  --format auto \
  --out trace.json

go run ./cmd/archscope-engine stitch analyze \
  --in ../../examples/stitching/access-result.json \
  --in ../../examples/stitching/trace-result.json \
  --in ../../examples/stitching/database-result.json \
  --time-window-seconds 60 \
  --out stitched.json

go run ./cmd/archscope-engine api-contract analyze \
  --openapi ../../examples/api-contract/openapi-orders.json \
  --access-result ../../examples/api-contract/access-result.json \
  --asyncapi ../../examples/api-contract/asyncapi-orders.json \
  --broker-result ../../examples/api-contract/broker-result.json \
  --out contract.json

go run ./cmd/archscope-engine architecture-docs draft \
  --in contract.json --in stitched.json \
  --out architecture-docs.json
```

Use `go run ./cmd/archscope-engine --help` and the
[Importer Support Matrix](./IMPORTER_SUPPORT_MATRIX.md) for the current command
surface.

## CI

`.github/workflows/engine-native.yml` now validates the unified
`apps/engine-native` module and the Wails frontend build.

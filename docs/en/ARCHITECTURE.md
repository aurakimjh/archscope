# ArchScope architecture: from recorded files to analysis and reports

[한국어](../ko/ARCHITECTURE.md) | [Plain-language solution guide](SOLUTION_OVERVIEW.md) | [User manual](USER_GUIDE.md)

ArchScope is a **desktop program that reads files, performs analysis and saves
investigations on the user's computer**. Its screens and analysis functions belong
to one product. A command-line tool also uses shared Go engine code. This guide
moves from the overall picture to storage so you can explain how the product works.

Arrows show requests or data moving between components. Dotted AI links in the
data-boundary diagram identify optional connections; dotted arrows in the saving
sequence are responses. Original files are not automatically sent to every screen
or optional feature. Read the conditions beneath each diagram.

## 1. The overall picture

![Local files enter a Go engine whose results support screens, saved investigations and reports](diagrams/architecture/01-overview.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 01-overview -->
```mermaid
flowchart LR
  subgraph PC["User computer"]
    F["Collected files"] --> E["Go analysis engine"]
    U["Desktop screens"] -->|Analysis request| E
    C["Command-line tool"] -->|Files and options| E
    E --> R["Analysis results"]
    R -->|Graphs and tables| U
    R --> S["Saved investigations"]
    R --> X["Reports and exported files"]
  end
```

</details>

The user chooses a file and analysis options in the desktop app. Go reads the file
and creates a result; the screens display it as graphs and tables. Saving related
results as a case and exporting a report are explicit user actions.

The command-line tool, or CLI, receives files and options through commands instead
of screen controls. Automation can use shared engine code, although screen features
and commands do not all have a one-to-one correspondence.

**A way to explain it:** “Give the app recorded files, and the engine on your
computer organizes them. Inspect the results, save an investigation or create a report.”

| Part | Plain-language role | What users encounter |
| --- | --- | --- |
| Input files | Previously collected application and server records. | Logs, profiles, dumps, traces and resource measurements |
| Desktop screens | Choose files/options and inspect results. | Analysis tools, charts, search and settings |
| Go engine | Read records, calculate values and describe recorded conditions. | Completion state, diagnostics and results |
| Case storage | Keep related material as a saved investigation. | Saved-case list, reopening and comparison references |
| Export | Turn results into files for sharing. | Supported HTML reports, CSV, JSON, PowerPoint and other outputs |

## 2. How do screens reach the engine?

![React screens use the Wails bridge and Go service functions to reach analysis, cases, reporting and HTTP operations](diagrams/architecture/02-components.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 02-components -->
```mermaid
flowchart TB
  U["Screens and user actions<br/>React / TypeScript"] --> B["Connect screens to Go<br/>Wails bridge"]
  B --> S["Go service functions<br/>ProfilerService / EngineService / CaptureService"]
  S --> A["Read and analyze files<br/>Parsers / analyzers / profiler"]
  S --> Q["Query results and save cases<br/>analysis / cases"]
  S --> X["Create reports<br/>exporters / visuals"]
  S --> H["Optional HTTP operations<br/>capture / session / requestbuilder"]
```

</details>

React and TypeScript provide the screens. Wails displays them in the operating
system's WebView, a rendering component inside the app. An analysis action calls
a Go service function through the Wails bridge; results or progress return to the screen.

A **service** here is a group of Go functions called inside the same application.
It does not require a separate server installation. Wails connects windows, menus,
file selection and Go calls. Go engine code performs the analysis.

| Area | Responsibility | Responsibility kept elsewhere |
| --- | --- | --- |
| Screens | File/options selection, display, search and interaction | Original-log parsing and core calculations |
| Wails bridge and Go services | Route requests and connect progress, completion, cancellation and errors | Duplicating analysis rules in every screen |
| Parsers and analyzers | Read inputs, preserve measurement meaning, aggregate and diagnose | Screen layout and report presentation |
| Queries and cases | Read result pages, manage investigations and check comparison conditions | Inventing measurements absent from a source |
| Exporters | Convert results into tables, images and report formats | Reparsing originals to create a report |
| HTTP functions | Supported collection sessions, request sending and traffic processing | Unconditional capture of every application's traffic |

Long-running operations use task IDs and state. Some paths emit completion events;
catalog imports expose job-state queries. The waiting mechanism varies by feature.
After cancellation, inspect the latest operation's state before using a result.

## 3. How does a file become graphs and a report?

![Format checks, parsing, normalization and analysis produce AnalysisResult for queries, case saving and export](diagrams/architecture/03-analysis-flow.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 03-analysis-flow -->
```mermaid
flowchart TB
  F["Original file"] --> D["Check format and options"]
  D --> P["Read records<br/>Parser"]
  P --> N["Records ready to calculate<br/>Normalized model"]
  N --> A["Aggregate and diagnose<br/>Analyzer"]
  A --> R["Shared result structure<br/>AnalysisResult"]
  R --> V["Queries for display<br/>Graphs and tables"]
  R --> S["Save a case"]
  R --> X["Convert for reporting<br/>Exporter"]
  X --> O["HTML / CSV / JSON / PPTX"]
```

</details>

Consider an access-log analysis:

1. **Check the input:** Inspect format, selected options and processing limits.
   Ambiguous automatic detection may require explicit selection of a supported format.
2. **Read records:** A parser reads lines or events and records unreadable content in diagnostics.
3. **Organize records:** Preserve units, time, original references and missing states in a structure that can be calculated.
4. **Calculate and diagnose:** An analyzer produces counts, durations, error summaries and other results.
5. **Use the result:** Screens query graphs and tables; the user chooses whether to save or export.

This is a conceptual separation of responsibilities. Catalog imports use bounded
intermediate records and explicit normalization. Existing dedicated analyzers and
the profiler also have paths that connect parsing and calculation internally.
Every input does not pass through the same temporary file or function.

### The shared result format

**AnalysisResult** is the shared result structure used to bring different kinds
of analysis into screens and reports. It records what was analyzed, the resulting
numbers and tables, and the conditions that limit interpretation.

| Field | Meaning | Example |
| --- | --- | --- |
| `type` | Kind of result | Access-log, GC or trace analysis |
| `source_files` | Files from which the result came | Selected input paths |
| `created_at` | Time the result was created | Distinct from source collection time |
| `summary` | Key numbers to inspect first | Request or sample counts |
| `series` | Values used for graphs | Requests over time or distributions |
| `tables` | Detailed rows | URL statistics or event lists |
| `charts` | Information for chart presentation | Chart types and display configuration |
| `metadata` | Conditions needed for interpretation | Diagnostics, units, versions and coverage |

A shared shape does not make every operation available for every result. Its type
and version need compatible readers/providers for tables, detail views and comparison.
Unknown values remain missing or unavailable rather than being turned into zero.

The general structure is `internal/models.AnalysisResult`; the existing profiler
keeps its detailed `internal/profiler.AnalysisResult`. Some profiler CLI commands
serialize that specialized structure directly. Paths connecting it to the common
workspace adapt the shape where needed. See the [data model](DATA_MODEL.md) for
precision and source-specific extension rules.

**A way to explain it:** “Reading records and calculating results are separate
jobs. The shared result format lets the same analysis feed screens, saved cases and reports.”

## 4. How does a visible result differ from a saved case?

![Explicit case saving preserves result JSON and references; reopening restores the saved snapshot](diagrams/architecture/04-case-lifecycle.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 04-case-lifecycle -->
```mermaid
sequenceDiagram
  actor U as User
  participant W as Workspace screen
  participant G as Go services
  participant S as Local case store
  U->>W: Save the investigation
  W->>G: Pass the result and save request
  G->>S: Save result JSON and related references
  S-->>G: Case ID and saved revision
  G-->>W: Confirm the save
  U->>W: Reopen a saved investigation
  W->>G: Pass case and result IDs
  G->>S: Read the saved result JSON
  S-->>G: Return the saved snapshot
  G-->>W: Return the result view and query reference
  Note over W,S: Reanalysis of originals is a separate user action
```

</details>

The workspace gathers results currently under investigation. A **case** is an
investigation explicitly saved for reopening. Seeing a result on screen and
successfully saving a case are separate states.

A case can retain result JSON together with references to sources, capture context
and comparison baselines. Sources can be external references or managed copies.
That choice affects source availability when the case is reopened.

| Retained item | Purpose | Condition to understand |
| --- | --- | --- |
| Workspace list | Choose results and operate screens | A visible list alone does not guarantee durable saving |
| Analysis-result cache | Support repeated queries and display | Subject to retention policy and live ownership references |
| Saved case | Revisit an investigation and its results | Requires explicit successful saving |
| Source reference or copy | Inspect provenance and reanalyze | Moving or changing an external original affects availability |
| Exported report | Share or present findings | A separate file that does not update automatically |

Reopening reads the saved JSON. Running an original through a newer analyzer
requires explicit reanalysis. Before/after comparisons also check compatible units,
measurement methods, entities and capture context. Hashes help detect changed content.

The default state root is `ArchScope/diagnostics` under the operating system's user
configuration directory. `case-store` holds cases; `evidence-cache` supports result
queries. An absolute `ARCHSCOPE_STATE_ROOT` selects an isolated location for
validation or other explicitly separated runs.

**A way to explain it:** “The workspace is the material you have open. A case is the
investigation you saved. Reopen it to see the saved result; reanalyze to calculate again.”

## 5. Which data can leave the computer?

![Basic file analysis stays local; optional Ollama and HTTP paths have separate data boundaries](diagrams/architecture/05-data-boundaries.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 05-data-boundaries -->
```mermaid
flowchart TB
  subgraph PC["User computer"]
    subgraph BASIC["Basic file analysis"]
      F["Local files"] --> E["Analysis engine"] --> R["Results and reports"]
    end
    subgraph OPTIONAL["Separate features used explicitly"]
      A["AI interpretation helpers"]
      B["Send an HTTP request<br/>Request Builder"]
      C["Windows HTTP proxy capture"]
    end
    L["Local Ollama<br/>Off by default"]
    R -. Selected evidence and redaction .-> A
    A -. localhost connection .-> L
  end
  T["Target server selected by the user<br/>or addressed by captured traffic"]
  B -->|Send request| T
  C -->|Forward supported proxy requests| T
```

</details>

Basic file analysis, case storage and report generation run on the user's computer.
They do not upload inputs to a hosted analysis service. Connection features are separate.

| Path | Destination | Conditions |
| --- | --- | --- |
| File analysis and saving | Local engine and user storage | Supported inputs and processing limits |
| AI interpretation helpers | Ollama on the same computer, through localhost | Off by default; selected evidence redaction and response evidence-reference validation |
| Request Builder | User-selected HTTP target | Explicit request send |
| Windows HTTP capture | Server addressed by supported proxied requests | Explicit session start, capture conditions and security preflight |

`internal/aiinterpretation` contains a localhost execution client, sensitive-value
redaction and evidence validation. The desktop's `EvaluateAiInterpretation` entry
point validates AI output. The AI connection in this diagram identifies the helper
module boundary; it does not imply automatic generation from every analysis screen.
Basic analysis remains usable without AI.

**Offline session mode** denies capture, Request Builder, Ollama and automation
control. Use preconverted JFR JSON. This policy guards app-owned operations;
actual OS/WebView traffic still needs separate system-level observation. See the
[offline guide](OFFLINE_PACKS.md) for preparing required rendering components and tools.

## 6. What is inside the installed product?

![Shared Go code builds a desktop app and CLI; native WebViews render each platform desktop](diagrams/architecture/06-distribution.svg)

<details>
<summary>View diagram source (Mermaid)</summary>

<!-- architecture-diagram: 06-distribution -->
```mermaid
flowchart TB
  G["Shared Go engine code"] --> D["Build the desktop app<br/>archscope-app"]
  G --> C["Build the command-line tool<br/>archscope-engine"]
  F["Build React screens<br/>Local frontend assets"] --> D
  D --> M["macOS app<br/>System WebKit"]
  D --> W["Windows app<br/>WebView2"]
  D --> L["Linux app<br/>GTK4 / WebKitGTK"]
  C --> S["Terminal and automation<br/>File analysis and exports"]
```

</details>

Production desktop binaries embed the built frontend assets. Wails connects the
operating system's WebView, windows, menus and file selection. The WebView renders
screens; Go code running with the app performs analysis.

| Execution form | How it is used | Requirements |
| --- | --- | --- |
| Desktop app | Open a window to analyze and inspect results | Platform WebView and native runtime components |
| Go CLI | Run commands from a terminal or automation | Matching OS/architecture executable, inputs and command-specific tools |
| Development | Attach development assets to a Wails window | Go, Node.js, Wails CLI, Task and platform development tools |

Opening the development Vite URL alone does not initialize the product's Go bridge.
Python/FastAPI, standalone browser, Electron and server-hosting paths belong to
retired implementations. Docker cross-compilation is a development tool for
producing native artifacts.

Current RC2 packages target macOS Apple Silicon arm64, Windows x64 and Linux x64.
The diagram explains platform structure, rather than claiming a distributed package
for every CPU architecture. Read the [release notes](releases/v0.4.0-rc.2.md) for
installation conditions and actual qualification.

## 7. Mapping the diagrams to code

| Role | Representative code |
| --- | --- |
| App startup and service registration | [`main.go`](../../apps/engine-native/cmd/archscope-app/main.go) |
| Screen-to-Go calls | [`frontend/src/bridge`](../../apps/engine-native/cmd/archscope-app/frontend/src/bridge) |
| Workspace screen state | [`analysisWorkspace.ts`](../../apps/engine-native/cmd/archscope-app/frontend/src/state/analysisWorkspace.ts) |
| Catalog imports and jobs | [`internal/analysis`](../../apps/engine-native/internal/analysis), [`internal/ingestion`](../../apps/engine-native/internal/ingestion) |
| Parsing and analysis | [`internal/parsers`](../../apps/engine-native/internal/parsers), [`internal/analyzers`](../../apps/engine-native/internal/analyzers) |
| Specialized profiler | [`internal/profiler`](../../apps/engine-native/internal/profiler) |
| Shared results and query rules | [`internal/models`](../../apps/engine-native/internal/models), [`internal/resultcontract`](../../apps/engine-native/internal/resultcontract) |
| Case saving and reopening | [`caseservice.go`](../../apps/engine-native/cmd/archscope-app/caseservice.go), [`internal/cases`](../../apps/engine-native/internal/cases) |
| Reports and visual artifacts | [`internal/exporters`](../../apps/engine-native/internal/exporters), [`internal/visuals`](../../apps/engine-native/internal/visuals) |
| HTTP operations | [`internal/capture`](../../apps/engine-native/internal/capture) |
| AI helpers and validation | [`internal/aiinterpretation`](../../apps/engine-native/internal/aiinterpretation) |
| Offline operation policy | [`internal/netpolicy`](../../apps/engine-native/internal/netpolicy), [`internal/distribution`](../../apps/engine-native/internal/distribution) |
| Dependency-boundary checks | [`boundaries_test.go`](../../apps/engine-native/internal/architecture/boundaries_test.go) |

Keep parser, analyzer, exporter and UI responsibilities separate. Dependency checks
keep new normalized models and analyzers independent of source readers and screen
code, with explicit existing compatibility exceptions. A new supported format also
needs the relevant result contract and query rules.

Active source lives in `apps/engine-native/`; current documents live in `docs/en`
and `docs/ko`. Retired Python and browser implementations remain in `archive/`
for reference. Use the [native app guide](NATIVE_APP.md) for build/test commands.

### Editing and regenerating diagrams

The collapsed Mermaid blocks in this document are the editable sources. SVG files
provide the displayed diagrams and can also be opened separately for explanation
material. Prepare Mermaid CLI 11.12.0 and an executable Chromium environment, then
run from the repository root:

```bash
MERMAID_CLI=/path/to/mmdc node scripts/render-architecture-diagrams.mjs
```

If a browser path is required, set `MERMAID_PUPPETEER_CONFIG` to a Puppeteer JSON
configuration file. These documentation tools are not product Go/npm dependencies.

## Further reading

- [Plain-language solution guide](SOLUTION_OVERVIEW.md): features and practical examples
- [User manual](USER_GUIDE.md): procedures to follow on screen
- [Input support table](IMPORTER_SUPPORT_MATRIX.md): tools and supported formats
- [Data model](DATA_MODEL.md): result structures, precision, versions and comparisons
- [Parser design](PARSER_DESIGN.md): ingestion limits, diagnostics and cancellation
- [Case and evidence queries](CASE_EVIDENCE_QUERIES.md): saved searches and baselines
- [Execution tracker](../../work_status.md): implementation, independent review and runtime acceptance

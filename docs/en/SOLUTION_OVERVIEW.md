# ArchScope solution overview

[한국어](../ko/SOLUTION_OVERVIEW.md) · [User manual](USER_GUIDE.md)

ArchScope is a local-first desktop workspace for incident and performance
investigation. It helps teams turn collected operational evidence into
inspectable observations, comparable results and reports, while retaining
source references, measurement meaning and explicit uncertainty.

## Who uses it

| Role | Typical work |
| --- | --- |
| Developer / performance engineer | Inspect expensive call paths, waiting stacks, GC pauses and compatible before/after profiles |
| Application architect | Relate request latency, service calls, runtime behavior and deployment evidence; prepare evidence-backed review material |
| Technical architect / operator | Investigate CPU, scheduling, memory, storage, network and platform symptoms using supported collected evidence |
| DBA | Read slow-query/plan evidence and supported DB/socket snapshots alongside application requests and traces |
| AI serving / GPU engineer | Inspect documented LLM spans, serving metrics and CPU/GPU intervals within their qualified producer and capture scope |

## From symptom to report

```mermaid
flowchart LR
  A[Collected files and capture context] --> B[Parse and inspect diagnostics]
  B --> C[Charts, tables and source drilldown]
  C --> D[Workspace and saved case]
  D --> E[Compatible baseline comparison]
  D --> F[Evidence board and reports]
  E --> F
```

1. Define the symptom, target and interval. Retain producer/version, process
   identity, clock, unit, sample period, losses and workload context where available.
2. Open a dedicated analyzer or use workspace evidence import. Inspect parsing,
   coverage, missing values and limits before interpreting summaries.
3. Drill into profiles, event tables, timelines and source references. Correlate
   another source when a hypothesis needs evidence beyond the current input.
4. Explicitly save the investigation as a case. Search retained evidence and bind
   a baseline only when source and measurement compatibility conditions allow it.
5. Export observations and their limits as charts, tables, HTML, PowerPoint or
   a report pack. Keep facts, interpretations and next checks separate.

The [manual](USER_GUIDE.md) covers 12 analysis screens, Analysis Workspace,
seven downstream workspace tools and Settings. Some analyzers register results
automatically; general imports and selected scopes require an explicit action.
Verify workspace registration and case saving separately.

## Evidence and analysis

| Question | Evidence and view |
| --- | --- |
| Which requests are slow or failing? | Access/edge logs, traces and Jennifer MSA; request/URL tables, timelines and Service Flow |
| Where is execution time spent? | Supported CPU/wall/lock profiles; flamegraphs, call-path drilldown and profile diff |
| Are pauses or persistent waits involved? | GC/JFR/native-memory and exception evidence, single/repeated multi-runtime dumps; pause, stack and lock views |
| What does the client observe? | HAR/session files, Chrome/V8 CPU and Lighthouse JSON; HTTP inspectors and browser analysis |
| What happens below the application? | Metric history, supported perf-script/scheduler and constrained BPF histogram exports, runtime and DB/socket evidence |
| What is visible in an AI workload? | Supported LLM spans, serving evidence, GPU observations and CPU/GPU execution intervals; timing and source-aware projections |
| How do we communicate the finding? | Cases, Evidence Board, Incident Timeline, SLO/Golden Signals, Service Flow, report diff and export tools |

Consult the [importer matrix](IMPORTER_SUPPORT_MATRIX.md) before preparing data.
It distinguishes original producer exports, canonical transport models,
synthetic fixtures and version-specific qualification. Binary JFR conversion
requires an explicitly configured installed JDK; offline sessions use
preconverted JSON. See [input assistance](INPUT_ASSISTANCE.md).

## Deployment and data boundary

The active product is a Go engine/Cobra CLI and Wails 3.1.0 native desktop app
with a React/TypeScript frontend. Current RC2 packages target macOS arm64,
Windows x64 and Linux x64. See [native setup](NATIVE_APP.md) and
[release requirements](releases/v0.4.0-rc.2.md). Five UI languages are available;
manuals are maintained in English and Korean.

File analysis, case storage and exports stay local without a hosted analysis
backend. Optional localhost Ollama interpretation is off by default and applies
redaction and evidence-reference checks. Windows explicit-proxy HTTP/1.x capture
requires explicit use; body collection is default-off and subject to actual
security preflight. Request Builder sends to the selected endpoint.
[Offline sessions](OFFLINE_PACKS.md) deny capture, Request Builder, Ollama and
automation control. Dependencies must be prepared before disconnected use.

## Scope and qualification

- General profiles, system and GPU analysis consume previously collected files.
  Windows HTTP capture is a separate collection workflow; arbitrary process,
  service, driver or proxy-ignoring traffic reach is not implied.
- No Java heap-dump analysis engine, automatic source modification, continuous
  fleet monitoring service or server/browser deployment is provided.
- Comparisons require compatible measurements and capture context. Missing
  evidence remains unavailable; a correlated timeline does not prove causality.
- vLLM-specific alias qualification, actual CUDA/NCCL execution and natural
  swap/pressure evidence remain separate gates. Synthetic models and external
  captures retain their documented scope.
- RC2 is for controlled evaluation. Windows body-rich import memory and the full
  reference, native UI, language/IME and OS-DPI matrices retain open acceptance.
  Read [release limitations](releases/v0.4.0-rc.2.md) and the
  [execution tracker](../../work_status.md) for the recorded state.

## Next reading

- [User manual](USER_GUIDE.md) — first analysis, saving cases and guided investigations
- [Documentation index](README.md) — detailed evidence and workflow guides
- [Architecture](ARCHITECTURE.md) · [Data model](DATA_MODEL.md) — component boundaries and common `AnalysisResult`

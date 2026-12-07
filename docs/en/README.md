# ArchScope documentation

[한국어](../ko/README.md) · [Repository home](../../README.md)

Start with the [solution overview](SOLUTION_OVERVIEW.md), then follow the
[user manual](USER_GUIDE.md) for a first analysis. The active product is the
Go/Wails native desktop app and Go CLI.

Repository candidate: [v0.4.0-rc.2 — release scope and remaining qualification](releases/v0.4.0-rc.2.md).
Feature guides specify supported inputs and limits. Design documents describe
contracts or proposals; the [execution tracker](../../work_status.md) records
implementation, review and runtime acceptance separately.

## Getting started

- [Solution overview — audience, use cases, investigation flow and boundaries](SOLUTION_OVERVIEW.md)
- [User manual — 12 analysis screens, workspace, seven downstream tools and Settings](USER_GUIDE.md)
- [Native app — platform setup, development, tests, packaging and CLI](NATIVE_APP.md)
- [Importer support matrix — formats, producer versions, bounds and qualification](IMPORTER_SUPPORT_MATRIX.md)
- [Input assistance — input inspection, manual collection and local JFR conversion](INPUT_ASSISTANCE.md)
- [Desktop ribbon and five UI languages](DESKTOP_RIBBON_AND_LANGUAGES.md)
- [Desktop layout by feature](DESKTOP_CONTENT_LAYOUT.md)

## Evidence and investigation guides

- [Original profiles — source semantics, selection and compatible comparison](PROFILE_SOURCE_IMPORT.md)
- [Multi-runtime thread dumps](MULTI_LANGUAGE_THREADS.md)
- [Chrome/V8 CPU profile analysis](CHROME_DEVTOOLS_CPUPROFILE.md)
- [HTTP capture — Windows collection, session analysis and security conditions](SYSTEM_HTTP_CAPTURE.md)
- [Case search, evidence queries and baseline binding](CASE_EVIDENCE_QUERIES.md)
- [Metric history and interval comparisons](METRIC_HISTORY.md)
- [File-only perf and constrained BPF evidence](SYSTEM_EVIDENCE.md)
- [Runtime evidence](RUNTIME_EVIDENCE.md)
- [System, database and socket snapshots](SYSTEM_DB_SNAPSHOTS.md)
- [Benchmark, crash and execution comparison evidence](EXECUTION_EVIDENCE.md)
- [LLM trace evidence](LLM_TRACE_EVIDENCE.md)
- [GPU and inference serving evidence — qualified routes and remaining gates](INFERENCE_EVIDENCE.md)
- [CPU/GPU execution intervals and qualification limits](GPU_EXECUTION_EVIDENCE.md)
- [Apple Silicon evidence](APPLE_SILICON_EVIDENCE.md)
- [Report-ready images and tables](VISUAL_ARTIFACTS.md)
- [Offline sessions, data packs and distribution](OFFLINE_PACKS.md)

## Engineering and design references

- [Architecture — engine, UI and component responsibilities](ARCHITECTURE.md)
- [Data model — common AnalysisResult and specialized evidence contracts](DATA_MODEL.md)
- [Parser and ingestion design](PARSER_DESIGN.md)
- [Chart design](CHART_DESIGN.md)
- [Chart Studio design](CHART_STUDIO_DESIGN.md)
- [Runtime stack classification](RUNTIME_CLASSIFICATION.md)
- [Percentile policies](PERCENTILE_POLICIES.md)
- [Report export design](REPORT_EXPORT_DESIGN.md)
- [Advanced diagnostics](ADVANCED_DIAGNOSTICS.md)
- [Optional local AI interpretation](AI_INTERPRETATION.md)
- [Local diagnostics evolution design — implementation status is tracked separately](LOCAL_DIAGNOSTICS_EVOLUTION_DESIGN.md)
- [Independent revalidation request — not a review verdict](LOCAL_DIAGNOSTICS_REVALIDATION.md)
- [OTLP Profiles decision note](OTLP_PROFILES_DECISION.md)
- [Performance measurement](PERFORMANCE.md)
- [Roadmap](ROADMAP.md)
- [Demo-site data workflow](DEMO_SITE_DATA.md)

## Historical references

- [Electron/FastAPI bridge PoC — historical architecture](BRIDGE_POC_UX_FLOW.md)
- [Packaging plan — historical; use the native app guide for current packaging](PACKAGING_PLAN.md)

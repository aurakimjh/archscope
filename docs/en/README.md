# ArchScope documentation

[한국어](../ko/README.md) | [Repository home](../../README.md)

New to ArchScope? Read the [plain-language solution guide](SOLUTION_OVERVIEW.md)
for examples and terms. Follow the [user manual](USER_GUIDE.md) for procedures
on screen. Development setup and internal design references are listed separately.

Current evaluation candidate: [v0.4.0-rc.2](releases/v0.4.0-rc.2.md).
Its release notes describe installation and remaining validation. A design document
does not mean every described feature is implemented and validated; check the
[execution tracker](../../work_status.md) for the recorded status.

## Getting started

- [Plain-language solution guide: examples and terminology](SOLUTION_OVERVIEW.md)
- [User manual: analysis, saving and reporting procedures on screen](USER_GUIDE.md)
- [Development setup: tools, builds and command-line use](NATIVE_APP.md)
- [Input support table: which tools and file versions are supported](IMPORTER_SUPPORT_MATRIX.md)
- [Input assistance: prepare files and convert JFR](INPUT_ASSISTANCE.md)
- [Desktop ribbon and five UI languages](DESKTOP_RIBBON_AND_LANGUAGES.md)
- [Desktop layout by feature](DESKTOP_CONTENT_LAYOUT.md)

## Guides by investigation task

- [Read original profiles and understand comparison conditions](PROFILE_SOURCE_IMPORT.md)
- [Inspect waiting work in thread dumps from supported languages](MULTI_LANGUAGE_THREADS.md)
- [Analyze JavaScript execution from browsers and Node.js](CHROME_DEVTOOLS_CPUPROFILE.md)
- [Inspect HTTP requests and responses; Windows collection and security conditions](SYSTEM_HTTP_CAPTURE.md)
- [Search saved investigations and choose a comparison reference](CASE_EVIDENCE_QUERIES.md)
- [Inspect numeric measurements over time and compare intervals](METRIC_HISTORY.md)
- [Inspect operating-system execution and waiting: supported perf/BPF files](SYSTEM_EVIDENCE.md)
- [Inspect language-specific runtime records](RUNTIME_EVIDENCE.md)
- [Inspect server, database and connection state at a point in time](SYSTEM_DB_SNAPSHOTS.md)
- [Analyze performance-test and crash records](EXECUTION_EVIDENCE.md)
- [Inspect recorded LLM request steps and timing](LLM_TRACE_EVIDENCE.md)
- [Inspect GPU and AI-service records: supported inputs and limits](INFERENCE_EVIDENCE.md)
- [Inspect CPU/GPU task intervals](GPU_EXECUTION_EVIDENCE.md)
- [Inspect resource and execution records from Apple Silicon](APPLE_SILICON_EVIDENCE.md)
- [Create images and tables for reports](VISUAL_ARTIFACTS.md)
- [Use offline sessions and data packs](OFFLINE_PACKS.md)

## Internal structure and design for developers

- [Architecture: internal components and their roles](ARCHITECTURE.md)
- [Data model: result structures and shared rules](DATA_MODEL.md)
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

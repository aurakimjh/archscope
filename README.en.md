# ArchScope

**Open recorded data to investigate slow services and errors, then turn the findings into reports.**

[한국어](README.ko.md) | [Repository home](README.md)

ArchScope is a desktop program that analyzes files collected from servers and
applications on your own computer. It turns long records into graphs and tables
so you can inspect slow requests, expensive functions and periods with more errors.

For example, when order lookup becomes slow, you can find affected URLs in request
logs, examine application execution records, save related results as one
investigation and export a report or PowerPoint file.

Developers, operators, application architects, technical architects and database
administrators can use the same recorded data to discuss a problem.
The [plain-language solution guide](docs/en/SOLUTION_OVERVIEW.md) explains each
workflow with inputs and examples.

## Main features at a glance

| Feature | What you can inspect or do | Main screens |
| --- | --- | --- |
| Requests and errors | Find slow URLs, response times and requests with errors. | Access log |
| Function execution | Inspect which functions ran and where the application waited. | Profiler |
| Cleanup pauses and waiting | Investigate memory-cleanup pauses and repeatedly waiting tasks. | GC log, JFR, Thread dumps |
| Service and database calls | Review calls across services alongside slow database work. | Trace import, MSA timeline, Service Flow |
| Browser and HTTP | Inspect JavaScript execution, page-audit findings and slow HTTP requests. | Browser CPU, Lighthouse audit, HTTP capture |
| Server resources and AI records | Inspect resource use, AI request durations, token counts and GPU intervals recorded in supported files. | Evidence import and detail views in Analysis Workspace |
| Saved investigations and comparison | Save related results as a case and compare compatible before/after measurements. | Analysis Workspace |
| Reports and presentation material | Arrange charts and tables, then save supported HTML, CSV, JSON and PowerPoint outputs. | Export Center, Chart Studio, Evidence Board |

Examples and detailed explanations of these features follow below.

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

Try the repository sample for your first analysis:

1. Open **Access log** in the desktop app.
2. Select [`sample-nginx-access.log`](examples/access-logs/sample-nginx-access.log), choose nginx and run analysis.
3. Check whether the file was read successfully, then inspect response-time and error charts.
4. Find the new result in **Analysis Workspace**.
5. Use **Export Center** to save an HTML report or JSON data.

Continue with the [user manual](docs/en/USER_GUIDE.md).

## Main features

### 1. Find slow requests and errors

An **access log** records incoming requests and their responses. The **Access log**
screen shows request counts, response times, status codes and URL tables. Use it
to narrow a broad complaint such as “the site is slow” to particular requests.
Supported server logs and exception records can provide more detail about errors.

### 2. Inspect where a program spends time

A **profile** records which functions a program executes or where it waits.
The **Profiler** screen presents function tables and a **flamegraph**: a picture
of function call paths, where width represents the share of the selected
measurement. Search for a function or select it to examine a path in more detail.
CPU profiles and profiles that include waiting measure different things, so keep
the collection method with the file.

### 3. Investigate memory-cleanup pauses and waiting work

The **GC log** screen shows pauses recorded while a Java program cleans up unused
memory. **Thread dumps** show what individual threads, or units of work, were doing
at particular moments. Several dumps can help investigate a task repeatedly waiting
in the same place. Supported repeated Java dumps in one file are also handled.
The JFR screen reads supported recordings of application events.

### 4. Follow calls across services and databases

A **trace** records a request as it passes through services. **Trace import** reads
supported trace files, and **Service Flow** shows connections contained in analysis
results. Supported slow-query records and query plans help you examine database
work alongside application requests. Check request identifiers and time ranges
before linking records; events occurring together do not establish a cause.

### 5. Inspect browser execution and HTTP requests

**Browser CPU** analyzes recorded JavaScript execution from a browser or Node.js.
**Lighthouse audit** reads a previously generated page-audit report and shows its
scores and improvement items. **HTTP capture** opens HAR and supported session
files to inspect URLs, status codes, durations and available response details.
Windows also provides an explicit collection feature for supported HTTP traffic.
Capturing sensitive content, including HTTPS bodies, needs separate settings and
successful security checks.

### 6. Examine server resources and AI execution records

View recorded numbers such as CPU and memory usage over time, or inspect supported
operating-system records of execution and waiting. AI-related files can provide
recorded request durations, token counts and GPU task intervals. A token is a small
unit of text processed by an AI model; GPUs are processors used for parallel work
such as AI computation. These workflows
import existing files; supported tools and versions are documented individually.
They do not automatically support every GPU or vLLM export.

### 7. Save an investigation and compare before and after

**Analysis Workspace** gathers related results. A **case** is a saved investigation
that you can reopen later. A **baseline** is a result chosen as the reference for
comparison. Compare results when their measurements, units and collection methods
are compatible. Adding a result to the workspace and saving a case are separate
steps.

### 8. Export charts and investigation results

**Export Center** saves supported results as HTML reports, CSV tables, JSON data,
PowerPoint and other supported outputs. **Chart Studio** works with charts, while
**Evidence Board** gathers material for a report. **Incident Timeline** helps you
inspect event order. **SLO / Golden Signals** shows service measures such as request
counts, errors and latency. Include the source coverage and missing information
when you share a conclusion.

The [input support table](docs/en/IMPORTER_SUPPORT_MATRIX.md) lists exact formats
and versions. A familiar language or file extension does not guarantee that every
producer export is supported. ArchScope has no Java heap-dump (`.hprof`) analysis
engine.

## Where is my data processed?

Reading files, analysis, case storage and report generation happen on your computer.
Those operations do not upload input files to a hosted analysis service.

Optional features can make connections. **Request Builder** sends an HTTP request
to the address you choose. Optional AI explanations are off by default and connect
only to Ollama running on the same computer. Check generated explanations against
the original records.

[Offline session mode](docs/en/OFFLINE_PACKS.md) denies capture, Request Builder,
Ollama and automation control. Prepare the required components before going offline.
Saved cases and reports can contain sensitive source content; review them before sharing.

## Running from source

The active implementation is in `apps/engine-native/`: a Go engine, a Wails 3.1.0
desktop app and a React/TypeScript frontend. Users of installation packages do not
need the development toolchain.

Developers need the Go version in [go.mod](apps/engine-native/go.mod), Node.js 22,
Wails CLI 3.1.0 and Task. Follow the [native setup guide](docs/en/NATIVE_APP.md).
From the repository root on macOS or Linux:

```bash
bash scripts/dev-desktop.sh
```

Windows PowerShell: `./scripts/dev-desktop.ps1`.
Use this entry point to open the desktop window; opening the Vite URL alone does
not initialize the product UI. The [engine README](apps/engine-native/README.md)
contains build and test instructions. Retired Python/browser sources in `archive/`
are reference-only.

## Further reading

- [Plain-language solution guide](docs/en/SOLUTION_OVERVIEW.md): examples, feature workflows and terminology
- [User manual](docs/en/USER_GUIDE.md): detailed screen-by-screen procedures
- [Documentation index](docs/en/README.md): find a guide for your task
- [Architecture](docs/en/ARCHITECTURE.md): internal components
- [Data model](docs/en/DATA_MODEL.md): analysis-result structures
- [Changelog](CHANGELOG.md)
- [Implementation and validation status](work_status.md)

RC2 is an evaluation release. Remaining work includes memory growth when repeatedly
opening some body-rich HTTP files on Windows, the complete screen and input-method
matrix, and additional actual-GPU validation. See the
[release notes](docs/en/releases/v0.4.0-rc.2.md) for the detailed scope.

[MIT License](LICENSE)

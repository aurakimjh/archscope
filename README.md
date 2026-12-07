# ArchScope

**Open recorded data to investigate slow services and errors, then share what you found.**

[한국어](README.ko.md) | [English](README.en.md) | [How it works](docs/en/SOLUTION_OVERVIEW.md) | [User manual](docs/en/USER_GUIDE.md)

ArchScope is a desktop program that turns recorded server and application data
into graphs, tables and reports on your own computer. Use it to find slow requests,
inspect expensive functions, review memory-cleanup pauses and examine related
service calls. Save the results as an investigation and compare suitable
measurements before and after a change.

For example, when order lookup becomes slow, start with request logs to find the
affected URLs. Use a profile to inspect function calls, gather the related results,
and export a report for an engineering discussion. The
[solution guide](docs/en/SOLUTION_OVERVIEW.md) explains the inputs, screens and
results for each feature. See the [Korean guide](docs/ko/SOLUTION_OVERVIEW.md)
for the same explanations in Korean.

## What you can investigate

| What you want to find out | Files to prepare | What to inspect |
| --- | --- | --- |
| Which requests were slow or failed? | Supported request and server logs | Response times, errors and URL tables |
| Where did the program spend time? | Recorded application profiles | Function call paths in a flamegraph and detailed tables |
| Was the application paused or waiting? | GC logs, JFR and thread dumps | Cleanup pauses and what tasks were doing at particular moments |
| Which service or database call took longer? | Traces, slow-query records and query plans | Recorded calls and connections between services |
| Why did a page load slowly? | Browser CPU recordings, Lighthouse JSON and HAR | JavaScript work, page-audit findings and HTTP requests |
| What happened on the server or GPU? | Supported resource measurements and execution records | Changes over time and recorded CPU/GPU task intervals |
| How can I revisit and explain the investigation? | Related analysis results | Saved cases, compatible comparisons, charts and reports |

A **profile** records function execution or waiting. A **thread dump** records what
tasks were doing at one moment. A **trace** follows a request across services.
The [solution guide](docs/en/SOLUTION_OVERVIEW.md) explains these terms with examples.

The [input support table](docs/en/IMPORTER_SUPPORT_MATRIX.md) lists exact formats,
tools and versions. General system/GPU features analyze previously collected files.
Windows also offers explicit HTTP collection, within its documented conditions.
Some Windows and GPU validation remains open; see the
[release notes](docs/en/releases/v0.4.0-rc.2.md).

## Start here

The repository's current candidate is **v0.4.0-rc.2**, for controlled evaluation.
Read the [release scope and remaining qualification](docs/en/releases/v0.4.0-rc.2.md)
before choosing a build from [GitHub Releases](https://github.com/aurakimjh/archscope/releases/tag/v0.4.0-rc.2).
RC2 packages target macOS Apple Silicon, Windows x64 and Linux x64; installation,
platform runtimes and signing details are in the release notes.

1. Launch the desktop app and open **Access log**.
2. Analyze [`sample-nginx-access.log`](examples/access-logs/sample-nginx-access.log).
3. Check whether the file was read successfully, then inspect response times and errors.
4. Find the result in **Analysis Workspace** and export HTML or JSON with **Export Center**.

Follow the [user manual](docs/en/USER_GUIDE.md) for saving cases, selecting
baselines and investigating specific symptoms.

## Run from source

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

## Where is data processed?

Reading files, analysis, saved investigations and report generation happen on your
computer. They do not upload inputs to a hosted analysis service. Optional Windows
HTTP collection, sending requests with Request Builder and AI explanations through
Ollama require explicit use. Ollama must run on the same computer.
[Offline session mode](docs/en/OFFLINE_PACKS.md) denies those operations and
automation control.

## Documentation and source code

- [English documentation](docs/en/README.md) | [한국어 문서](docs/ko/README.md)
- [Solution overview](docs/en/SOLUTION_OVERVIEW.md) | [솔루션 소개](docs/ko/SOLUTION_OVERVIEW.md)
- [Architecture](docs/en/ARCHITECTURE.md) | [아키텍처](docs/ko/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md) | [Execution status and acceptance gates](work_status.md)
- `apps/engine-native/` — active Go engine, command-line tools and Wails 3.1.0 desktop app
- `docs/{en,ko}/` — current guides and design references
- `examples/` — sample inputs; `scripts/` — development and verification tools
- `archive/` — retired implementations and historical material

## License

[MIT](LICENSE)

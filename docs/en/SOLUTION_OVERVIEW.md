# Understanding ArchScope

[한국어](../ko/SOLUTION_OVERVIEW.md) | [User manual](USER_GUIDE.md)

## What does it do?

ArchScope is a **desktop program for investigating slow services and errors using
recorded data**. Bring collected files to your computer, open them, and inspect
long records as graphs and tables. Examine interesting details, save related
results, and prepare a report to explain what you found.

For example, if order lookup becomes slow in the afternoon, use it to investigate:

- Which URLs took longer to respond?
- Which functions was the application running, and what was it waiting for?
- Were memory-cleanup pauses or errors recorded around the same time?
- After a change, did measurements collected under comparable conditions improve?

Here, **evidence** means the files you use for an investigation: request logs,
execution records, errors and resource measurements. Examples in this guide
illustrate a workflow; they are not observations from a production incident.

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

## Who uses it?

| Role | Example task |
| --- | --- |
| Developer or performance engineer | Inspect expensive functions and repeatedly waiting work before reviewing code. |
| Operator or technical architect | Examine requests, CPU, memory and server records from the incident period. |
| Application architect | Review service and database calls, then gather support for a design discussion. |
| Database administrator | Examine slow queries and query plans alongside application request records. |
| AI service engineer | Inspect recorded request durations, token counts and GPU intervals in supported files. |

## How does an investigation work?

```mermaid
flowchart LR
  A[Prepare recorded files] --> B[Open and analyze]
  B --> C[Inspect graphs and tables]
  C --> D[Save related results]
  D --> E[Compare before and after]
  D --> F[Export a report]
  E --> F
```

1. **Define the problem.** “Afternoon order lookup is slow” gives you a clearer
   target and interval than “the service is slow.”
2. **Prepare files from that period.** Choose request logs, profiles or other
   relevant inputs. Record where, when and with which tool they were collected.
3. **Open a file and check that it was read correctly.** Diagnostics tell you
   about unreadable lines, missing times and content excluded by processing limits.
4. **Inspect details in graphs and tables.** Select a slow URL, function or error
   period and follow its related records.
5. **Save the investigation.** Gather results in the workspace, then explicitly
   save a case. Seeing a result on screen does not mean it has been saved.
6. **Compare or report.** Use a compatible earlier result for comparison. Export
   what you found, including what the records could not establish.

## Main features with examples

### Find slow requests and errors

**Use this when:** “People say the site is slow, but I do not know which request to investigate.”

An **access log** records incoming addresses and responses. If it includes response
durations, you can use it to find slow requests.

- **Prepare:** A supported web-server or proxy access log.
- **Open:** Access log. Inspect request counts, durations, status codes and URL tables.
- **Use the result:** Narrow the investigation to order lookup, or check whether many URLs show errors together.

Status codes such as 500 indicate server errors. Your service's operating policy
determines which responses count as incidents. Server logs and exceptions can
provide more information about the error.

### Find expensive functions and waiting paths

**Use this when:** “I know the request is slow. Where should I look inside the program?”

A **profile** records which functions were executing or where a program was waiting.
ArchScope presents function tables and a **flamegraph** of call paths.

- **Prepare:** Supported exports from tools such as async-profiler, Arthas, pprof, py-spy or Speedscope.
- **Open:** Profiler. Search for a function or select part of the graph to inspect a call path.
- **Use the result:** Examine time spent calculating or the presence of waiting paths such as network reads.

Flamegraph width represents the share of the selected measurement. It does not
place execution in time order. CPU profiles and profiles that include waiting
have different meanings, and a sample count is not automatically a duration in milliseconds.

### Investigate cleanup pauses and waiting tasks

**Use this when:** “A Java service pauses intermittently, or a task waits for a long time.”

Java **garbage collection**, or GC, reclaims unused memory. Some phases can pause
the application. A **thread dump** records where individual threads were at one moment.

- **Prepare:** Supported GC logs, JFR recordings or thread dumps.
- **Open:** GC log, JFR or Thread dumps. Examine pause times, thread states and call paths.
- **Use the result:** Check whether a pause coincides with slow requests, or a task appears at the same waiting location across dumps.

One dump shows one moment. Investigating persistent waiting needs several records
from the same process. Events occurring at similar times are a lead to investigate;
they do not establish the cause of an incident by themselves.

### Follow service and database calls

**Use this when:** “An order request crosses several services and a database. Which calls took longer?”

A **trace** records a request as it moves through services. Import a supported file
to inspect individual calls and their relationships.

- **Prepare:** Supported trace exports, Jennifer transaction profiles, database slow-query records or query plans.
- **Open:** Trace import, MSA timeline, Service Flow and related workspace results.
- **Use the result:** Review service calls and database work to choose the next area for detailed investigation.

A **query plan** describes how a database intends to process a query. A long database
call does not establish that the SQL itself is the cause. Locks, connection waits,
network behavior and database load may need additional records.

### Investigate browser execution and HTTP traffic

**Use this when:** “Is the page slow because of JavaScript work or because of server responses?”

Open browser execution and network records separately. **HAR** is a file format
that browsers and other tools use to save HTTP request and response information.

- **Prepare:** Chrome/V8 CPU recordings, a previously generated Lighthouse JSON report, HAR or a supported session file.
- **Open:** Browser CPU, Lighthouse audit or HTTP capture.
- **Use the result:** Inspect JavaScript paths, page-audit findings, slow requests, status codes and recorded response details.

The app cannot recover bodies or timing data that the input did not record.
Windows also offers explicit HTTP collection, with support depending on the
collection method and target application. Body capture is off by default and
requires successful security preflight.

### Examine server resources and AI execution records

**Use this when:** “What happened on the server or GPU while requests were slow?”

A **metric** is a recorded number such as CPU usage, memory usage or request count,
often with a timestamp. Operating-system execution records can provide more detail
about running and waiting tasks. Token counts describe the amount of text processed
by an AI model, but different models can divide text into tokens differently.

- **Prepare:** Supported metric histories, perf or constrained BPF exports, database/socket snapshots, LLM request or GPU execution records.
- **Open:** Evidence import in Analysis Workspace and the relevant detail views.
- **Use the result:** Inspect recorded changes over time, request durations, token counts and CPU/GPU task intervals.

These features analyze previously collected files. Tool/version support is limited;
it does not imply every vLLM output or GPU environment is supported. Additional
actual CUDA/NCCL execution validation remains open. See the
[input support table](IMPORTER_SUPPORT_MATRIX.md) for exact formats.

### Save an investigation and compare results

**Use this when:** “I want to reopen today's investigation next week and compare it with a later result.”

**Analysis Workspace** gathers related results. A **case** is one saved investigation.
A **baseline** is a result selected as a comparison reference.

- **Prepare:** Related results and originals. For comparison, retain the collection conditions before and after the change.
- **Open:** Analysis Workspace. Register results, save a case, then search or compare retained data.
- **Use the result:** Revisit the material behind a decision and inspect differences between compatible measurements.

Different units, subjects, collection methods or time context can restrict
comparison. For example, CPU sample counts and request durations cannot be
compared as if they were the same measurement.

### Make a report or presentation

**Use this when:** “I need to explain the investigation in an engineering meeting or incident report.”

Arrange results as tables and charts, then save supported formats for sharing.

- **Open:** Export Center, Chart Studio, Evidence Board or Incident Timeline.
- **Create:** HTML reports, CSV tables, JSON data, PowerPoint, supported charts and report bundles.
- **Use the result:** Include affected requests, relevant graphs, event order and supporting records in your report.

Service Flow helps inspect service connections. SLO / Golden Signals helps inspect
service measures such as request counts, errors and latency. Each tool needs
appropriate analysis results; follow the [user manual](USER_GUIDE.md) for procedures.

## Example: order lookup has become slow

This illustrates an investigation sequence. Every situation does not require the same inputs.

1. Open access logs from the incident period and check whether order lookup actually took longer.
2. Review GC logs or profiles from that period for pauses or expensive calls.
3. If database work took longer, inspect supported slow-query records or query plans.
4. Gather related results in the workspace and save an “Order lookup investigation” case.
5. After a change, collect data the same way and compare it if the measurement conditions are compatible.
6. Separate confirmed observations, hypotheses and remaining checks in the report.

The purpose is to establish which records support a conclusion and choose the next
investigation step, rather than immediately declaring that the database is the cause.

## Terms used in the app

| Term | Meaning |
| --- | --- |
| CPU and GPU | A CPU handles general computation. A GPU handles many calculations in parallel, including graphics and AI work. |
| Log | A record of events such as requests, errors or application state. |
| Profile | Recorded data used to inspect which functions ran and where time was spent. |
| Thread dump | A snapshot of what individual tasks in a program were doing at one moment. |
| Trace | A record of a request passing through services. |
| GC and JFR | GC reclaims unused Java memory. Java Flight Recorder, or JFR, collects application execution events. |
| Metric | A numeric observation, such as CPU usage or request count. |
| HTTP and HAR | HTTP is the protocol for web requests and responses. HAR is a file format for recording that traffic. |
| LLM and token | An LLM is a large language model that processes or generates text. A token is a small unit of text processed by the model. |
| Drilldown | Selecting a summary item to inspect more detailed tables or source records. |
| Case | A saved investigation with related files and results. |
| Baseline | A result chosen as the reference for a comparison. |
| Parser diagnostics | Information about content read, skipped or rejected while processing a file. |

## Where is data processed?

File analysis, case storage and report generation happen on your computer.
Basic file analysis does not upload records to a hosted analysis service.

Optional AI explanations are off by default and connect only to Ollama running
on the same computer. Request Builder sends HTTP requests to the address you choose.
Windows collection also requires explicit use. [Offline session mode](OFFLINE_PACKS.md)
denies these features and automation control. Prepare required components before
disconnecting.

Local processing does not remove sensitive content from saved cases or reports.
Review and redact material before sharing it.

## Where do I check installation and support?

Current RC2 packages target macOS Apple Silicon, Windows x64 and Linux x64.
The UI offers English, Korean, Japanese, Simplified Chinese and Traditional Chinese;
detailed manuals are maintained in English and Korean.

ArchScope analyzes files in supported formats. It does not recover unrecorded events,
provide continuous fleet monitoring or include a Java heap-dump (`.hprof`) analysis
engine. Binary JFR conversion needs a configured local JDK; offline sessions use
preconverted JSON.

RC2 is an evaluation release. Remaining work includes memory growth when repeatedly
opening some files on Windows, the complete screen/input-method matrix and additional
actual-GPU validation. Read the [release notes](releases/v0.4.0-rc.2.md) for conditions.

- [User manual](USER_GUIDE.md): detailed procedures to follow on screen
- [Input assistance](INPUT_ASSISTANCE.md): choosing and preparing files
- [Input support table](IMPORTER_SUPPORT_MATRIX.md): support by producer and format
- [Native app guide](NATIVE_APP.md): development and build instructions
- [Documentation index](README.md): find all guides
- [Architecture](ARCHITECTURE.md): internal structure for developers
- [Execution tracker](../../work_status.md): implementation and validation status

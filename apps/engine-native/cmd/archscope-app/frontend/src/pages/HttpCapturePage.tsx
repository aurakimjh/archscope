import { HttpCommandProvider, useHttpCommands } from "@/hooks/useHttpCommands";
import { SlideOverPanel } from "@/components/SlideOverPanel";
import { HttpLegacyFileProbe } from "@/components/HttpLegacyFileProbe";
import { findingRequestIds } from "@/state/httpAnnotations";
import { HttpRequestBuilder } from "@/components/HttpRequestBuilder";
import * as CaptureService from "../../bindings/github.com/aurakimjh/archscope/apps/engine-native/cmd/archscope-app/captureservice";
import { Events } from "@wailsio/runtime";
import { Dialogs } from "@/bridge/dialogs";
// ─────────────────────────────────────────────────────────────────────
// [한글] HttpCapturePage.tsx — 실시간 HTTP 캡처 + 오프라인 HAR 분석 페이지.
//
// 책임/목적: engine `http_capture` 결과를 HTTP Analyzer 계열 도구와 같은
// 형태로 렌더. 화면은 두 층으로 나뉜다.
//   1) 접이식 세션 층 — 캡처 소스(라이브/HAR), 요약 메트릭, 충실도·리댁션
//      배너, 타임라인 브러시, 유사(pseudo) 프로세스 트리, 진단/비교/상관.
//   2) 분석 층 — HttpAnalyzerView. 상단 패킷 그리드 + 하단 상세 탭이며
//      이미지·CSS·스크립트를 포함한 모든 요청과 네트워크 타임 워터폴,
//      raw HTTP 재구성 텍스트를 이 안에서 본다.
// 순수 파생 로직은 state/httpCapture.ts 와 state/httpAnalyzer.ts 에 있고
// 이 파일은 표현/상호작용만 담당 (browserCpuProfile 패턴과 동일).
//
// LiveHttpCapturePanel은 Wails CaptureService의 세션/CA/event 계약을
// 담당하고 종료 후 동일한 AnalysisResult 렌더링 경로로 합류합니다.
// HAR 영역은 원본 충실도/방언을 그대로 노출하는 import 전용 경로입니다.
//
// 분모 계약(H-RG1 U1): brush 선택이나 필터가 활성화되면 요약 카드는 engine
// 전체 summary 대신 목록·트리와 동일한 필터링 행에서 재집계한 값을 보여주며,
// 상세 행 상한 때문에 이 값이 하한임을 배너로 명시합니다. Provenance(U3)는
// state/httpCapture.ts 의 순수 reducer 가 관리합니다.
// ─────────────────────────────────────────────────────────────────────
import { ChevronDown, ChevronRight, Loader2, Play } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import type {
  HttpCaptureAnalysisResult,
  HttpCaptureTimelineBucket,
} from "@/bridge/types";
import { ErrorPanel } from "@/components/AnalyzerFeedback";
import { DiagnosticsPanel } from "@/components/DiagnosticsPanel";
import { HttpCaptureComparisonPanel } from "@/components/HttpCaptureComparisonPanel";
import { HttpAnalyzerView } from "@/components/HttpAnalyzerView";
import { HttpCorrelationPanel } from "@/components/HttpCorrelationPanel";
import { LiveHttpCapturePanel } from "@/components/LiveHttpCapturePanel";
import { MetricCard } from "@/components/MetricCard";
import {
  WailsFileDock,
  type FileDockSelection,
} from "@/components/WailsFileDock";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { addWorkspaceResult } from "@/state/analysisWorkspace";
import { dispatchHttpCaptureDiff } from "@/state/httpCaptureDiff";
import { dispatchHttpCorrelation } from "@/state/httpCorrelation";
import { availableResourceKinds } from "@/state/httpAnalyzer";
import {
  CAPTURE_COVERAGE_LABEL_KEYS,
  CAPTURE_DETAIL_STORAGE_LABEL_KEYS,
  CAPTURE_FIDELITY_LABEL_KEYS,
  CAPTURE_MODE_LABEL_KEYS,
  CAPTURE_OBSERVATION_LABEL_KEYS,
  CAPTURE_PROVENANCE_HINT_KEYS,
  availableFidelities,
  availableMethods,
  availableMimeTypes,
  buildProcessTree,
  emptyFilter,
  extractCaptureMeta,
  extractHttpDiagnostics,
  extractRedaction,
  filterTransactions,
  formatBytes,
  httpCaptureReducer,
  httpDiagnosticIssueCount,
  initialHttpCaptureState,
  isFilterActive,
  projectSummary,
  resolveCaptureDetailStorage,
  resolveCaptureFidelity,
  resolveCaptureMode,
  resolveCaptureObservation,
  resolveCaptureProvenance,
  selectCaptureCoverageDistribution,
  selectCaptureFidelityDistribution,
  selectCaptureModeDistribution,
  selectFindings,
  selectHttpSummary,
  selectTimeline,
  selectTransactions,
  timelineWindow,
  type ProcessTreeNode,
  type SummaryProjection,
  type TransactionFilter,
} from "@/state/httpCapture";
import { formatMilliseconds, formatNumber } from "@/utils/formatters";

export function HttpCapturePage(): React.JSX.Element {
  return <HttpCommandProvider><HttpCaptureWorkspace /></HttpCommandProvider>;
}

function HttpCaptureWorkspace(): React.JSX.Element {
  const [helpOpen, setHelpOpen] = useState(false);
  useHttpCommands({help: () => setHelpOpen(true)});
  const { t } = useI18n();
  const [file, setFile] = useState<FileDockSelection | null>(null);
  const [state, dispatch] = useReducer(
    httpCaptureReducer,
    initialHttpCaptureState,
  );
  const { running, result, error, filter, selectedId } = state;
  // Workspace entry id of the currently rendered result, so the compare
  // action can seed the comparison panel with "this" session (T-582).
  const [resultEntryId, setResultEntryId] = useState<string | null>(null);
  // The capture source collapses once a result is on screen so the analyzer
  // grid owns the viewport; the session summary stays open by default because
  // its fidelity and redaction disclosures are part of reading the data.
  const [sourceOpen, setSourceOpen] = useState(true);
  const [sessionOpen, setSessionOpen] = useState(false);
  const fileToolsRef = useRef<HTMLDetailsElement>(null);
  const openAttempt = useRef(0);
  const openPath = useCallback(async (path: string) => {
    const attempt = ++openAttempt.current;
    dispatch({ type: "analyzeStart" });
    try {
      // Own the entire reply: metadata and auxiliary tables can also retain
      // strings backed by the browser transport response.
      const opened = structuredClone(await CaptureService.OpenCaptureFile(path));
      if (attempt !== openAttempt.current) return;
      const next = opened.result as unknown as HttpCaptureAnalysisResult;
      setFile(null);
      dispatch({ type: "analyzeSuccess", result: next, source: path });
      if (opened.selectedId)
        dispatch({ type: "select", id: opened.selectedId });
      const entry = addWorkspaceResult({
        result: next,
        httpTransactionRowsFingerprint: typeof next.metadata?.workspace_transaction_rows_fingerprint === "string" ? next.metadata.workspace_transaction_rows_fingerprint : undefined,
        title: `http_capture: ${path}`,
        sourceLabel: path,
      });
      setResultEntryId(entry.id);
    } catch (caught) {
      if (attempt === openAttempt.current)
        dispatch({
          type: "analyzeError",
          error: { code: "HTTP_SESSION_OPEN_FAILED", message: String(caught) },
        });
    }
  }, []);
  useEffect(() => {
    let disposed = false;
    void CaptureService.GetDesktopLaunchState()
      .then((state) => {
        if (!disposed && state.openPath) void openPath(state.openPath);
      })
      .catch(() => {});
    const off = Events.On("capture:open-file", (event) => {
      const path = (event.data as { path?: string })?.path;
      if (path) void openPath(path);
    });
    return () => {
      disposed = true;
      openAttempt.current++;
      off();
    };
  }, [openPath]);
  const openSession = async () => {
    if (running) return;
    try {
      const picked = await Dialogs.OpenFile({
        Title: t("httpFilesOpen"),
        Filters: [
          {
            DisplayName: "HTTP session / HAR / HALOG / XML",
            Pattern: "*.httpsession;*.har;*.json;*.xml;*.halog",
          },
        ],
      });
      const path = Array.isArray(picked) ? picked[0] : picked;
      if (path) await openPath(path);
    } catch (caught) {
      dispatch({
        type: "analyzeError",
        error: { code: "HTTP_SESSION_OPEN_FAILED", message: String(caught) },
      });
    }
  };

  const analyze = useCallback(async () => {
    if (!file || running) return;
    dispatch({ type: "analyzeStart" });
    setResultEntryId(null);
    try {
      const opened = structuredClone(await CaptureService.OpenCaptureFile(file.filePath));
      const next = opened.result as unknown as HttpCaptureAnalysisResult;
      dispatch({ type: "analyzeSuccess", result: next, source: file.filePath });
      const entry = addWorkspaceResult({
        result: next,
        httpTransactionRowsFingerprint: typeof next.metadata?.workspace_transaction_rows_fingerprint === "string" ? next.metadata.workspace_transaction_rows_fingerprint : undefined,
        title: `http_capture: ${file.originalName}`,
        sourceLabel: file.originalName,
      });
      setResultEntryId(entry.id);
    } catch (caught) {
      dispatch({
        type: "analyzeError",
        error: {
          code: "HTTP_CAPTURE_IMPORT_FAILED",
          message: caught instanceof Error ? caught.message : String(caught),
        },
      });
    }
  }, [file, running]);

  // Selecting or clearing a file drops any prior result so a stale success
  // can never render under the new source (U3 provenance).
  const onSelectFile = useCallback((selection: FileDockSelection) => {
    setFile(selection);
    dispatch({ type: "reset" });
    setResultEntryId(null);
  }, []);
  const onClearFile = useCallback(() => {
    setFile(null);
    dispatch({ type: "reset" });
    setResultEntryId(null);
  }, []);
  const onLiveStarted = useCallback(() => {
    setFile(null);
    dispatch({ type: "reset" });
    setResultEntryId(null);
  }, []);
  const onLiveFinalized = useCallback(
    (next: HttpCaptureAnalysisResult, sessionId: string) => {
      const source = `capture://${sessionId}`;
      setFile(null);
      dispatch({
        type: "analyzeSuccess",
        result: next,
        source,
      });
      const entry = addWorkspaceResult({
        result: next,
        title: `http_capture: ${sessionId}`,
        sourceLabel: source,
      });
      setResultEntryId(entry.id);
    },
    [],
  );

  // Collapsing is a one-time transition on the first result, not a lock: a
  // later reopen by the user is never undone by a subsequent analysis.
  const collapsedFor = useRef<string>("");
  useEffect(() => {
    const source = state.resultSource;
    if (!source || collapsedFor.current === source) return;
    collapsedFor.current = source;
    setSourceOpen(false);
    setSessionOpen(false);
    if (fileToolsRef.current) fileToolsRef.current.open=false;
  }, [state.resultSource]);

  // Desktop shortcuts can fail while file tools are collapsed. Show the
  // refusal together with the controls needed to retry the import.
  useEffect(() => {
    if (error && fileToolsRef.current) fileToolsRef.current.open = true;
  }, [error]);

  const summary = useMemo(() => selectHttpSummary(result), [result]);
  const captureMeta = useMemo(() => extractCaptureMeta(result), [result]);
  const redaction = useMemo(() => extractRedaction(result), [result]);
  const timeline = useMemo(() => selectTimeline(result), [result]);
  const allTransactions = useMemo(() => selectTransactions(result), [result]);
  const methods = useMemo(
    () => availableMethods(allTransactions),
    [allTransactions],
  );
  const mimes = useMemo(
    () => availableMimeTypes(allTransactions),
    [allTransactions],
  );
  const fidelities = useMemo(
    () => availableFidelities(allTransactions),
    [allTransactions],
  );
  const kinds = useMemo(
    () => availableResourceKinds(allTransactions),
    [allTransactions],
  );
  const filtered = useMemo(
    () => filterTransactions(allTransactions, filter),
    [allTransactions, filter],
  );
  const filterActive = isFilterActive(filter);
  const projection = useMemo(() => projectSummary(filtered), [filtered]);
  const tree = useMemo(() => buildProcessTree(filtered), [filtered]);
  const diagnostics = useMemo(() => extractHttpDiagnostics(result), [result]);
  const diagnosticIssues = httpDiagnosticIssueCount(diagnostics);
  const findings = useMemo(() => selectFindings(result), [result]);
  // The inline detail table is bounded, so recomputed selection metrics are a
  // floor over the visible rows rather than the full session.
  const boundedDetail = captureMeta
    ? captureMeta.transaction_rows < captureMeta.transactions
    : false;

  const patchFilter = useCallback(
    (patch: Partial<TransactionFilter>) =>
      dispatch({ type: "patchFilter", patch }),
    [],
  );
  const resetFilter = useCallback(
    () => dispatch({ type: "setFilter", filter: emptyFilter }),
    [],
  );
  const openById = useCallback(
    (id: string) => dispatch({ type: "select", id }),
    [],
  );

  const fileTools = (
<details ref={fileToolsRef} className="http-file-tools shrink-0">
        <summary className="cursor-pointer text-xs">{t("httpFileTools")}</summary>
      <div className="flex gap-2 text-xs">
        <Button variant="outline" size="sm" onClick={() => setHelpOpen(true)}>{t("httpDesktopHelpTitle")}</Button>
        <Button
          variant="outline"
          size="sm"
          disabled={running}
          data-open-file="true" onClick={() => void openSession()}
        >
          {t("httpFilesOpen")}
        </Button>
        <HttpLegacyFileProbe />
        {result && (
          <Button variant="outline" size="sm" onClick={onClearFile}>
            {t("httpFilesClose")}
          </Button>
        )}
      </div>
      <HttpRequestBuilder onReveal={() => {
        if (fileToolsRef.current) fileToolsRef.current.open = true;
      }} />

      {/* Capture source. Once a session is loaded this collapses by default so
          the analyzer gets the screen; reopening it is one click. */}
      <Disclosure
        title={t("httpCaptureSectionSource")}
        open={sourceOpen}
        onToggle={() => setSourceOpen((value) => !value)}
      >
        <div className="flex flex-col gap-4">
          <WailsFileDock
            label={t("httpCaptureLabel")}
            description={t("httpCaptureDescription")}
            accept=".har,.json,.halog"
            selected={file}
            onSelect={onSelectFile}
            onClear={onClearFile}
            browseLabel={t("browseFile")}
            dropHereLabel={t("dropHere")}
            errorLabel={t("error")}
            fileFilters={[
              {
                displayName: t("httpCaptureFilterHar"),
                pattern: "*.har;*.json;*.halog",
              },
              { displayName: "All files", pattern: "*.*" },
            ]}
            rightSlot={
              <Button
                type="button"
                size="sm"
                disabled={!file || running}
                onClick={() => void analyze()}
              >
                {running ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("analyzing")}
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    {t("analyze")}
                  </>
                )}
              </Button>
            }
          />
        </div>
      </Disclosure>

      <ErrorPanel
        error={error}
        labels={{ title: t("analysisError"), code: t("errorCode") }}
      />

      {!result && !error && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("httpCaptureEmpty")}
          </CardContent>
        </Card>
      )}

      {/* The analyzer is the primary surface: every captured request — images,
          stylesheets, scripts and all — with its network-time waterfall and
          raw protocol text. It sits above the session panels rather than
          below them. */}
      </details>
  );

  return (
    <main className="http-workspace flex min-w-0 flex-col gap-2 p-2">
      <SlideOverPanel open={helpOpen} onClose={() => setHelpOpen(false)} title={t("httpDesktopHelpTitle")}>
        <div className="space-y-4 p-4 text-sm">
          <p>{t("httpDesktopHelpCapture")}</p><p>{t("httpDesktopHelpInspect")}</p>
          <p>{t("httpDesktopHelpKeys")}</p><p>{t("httpDesktopHelpLimits")}</p>
        </div>
      </SlideOverPanel>
      {/* Opening an offline file clears result while running. Do not mount an
          idle live analyzer that would be destroyed as soon as the file loads. */}
      <LiveHttpCapturePanel
        toolbarSlot={fileTools}
        onStarted={onLiveStarted}
        onFinalized={onLiveFinalized}
        showAnalyzer={!result && !running}
      />

      {running && <p role="status" className="px-2 py-4 text-sm text-muted-foreground">{t("analyzing")}</p>}

      {result && (
        <HttpAnalyzerView
          exportSource={
            state.resultSource?.startsWith("capture://")
              ? { sessionId: state.resultSource.slice(10) }
              : state.resultSource
                ? { path: state.resultSource }
                : undefined
          }
          findings={findings}
          transactions={filtered}
          total={allTransactions.length}
          methods={methods}
          mimes={mimes}
          fidelities={fidelities}
          kinds={kinds}
          filter={filter}
          filterActive={filterActive}
          onFilter={patchFilter}
          onReset={resetFilter}
          selectedId={selectedId}
          onSelect={openById}
          bounded={boundedDetail}
          boundedNote={t("httpCaptureScopeBoundedNote")}
        />
      )}

      {result && (
        <Disclosure
          title={t("httpCaptureSectionSession")}
          open={sessionOpen}
          onToggle={() => setSessionOpen((value) => !value)}
        >
          <div className="flex flex-col gap-4">
            {summary && (
              <section className="flex flex-col gap-2">
                <ScopeBanner
                  active={filterActive}
                  bounded={boundedDetail}
                  shown={filtered.length}
                  detailTotal={allTransactions.length}
                  t={t}
                />
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {filterActive ? (
                    <ProjectionCards projection={projection} t={t} />
                  ) : (
                    <>
                      <MetricCard
                        label={t("httpCaptureMetricTransactions")}
                        value={formatNumber(summary.total_transactions)}
                      />
                      <MetricCard
                        label={t("httpCaptureMetricErrorRate")}
                        value={`${(summary.error_rate * 100).toFixed(1)}%`}
                      />
                      <MetricCard
                        label={t("httpCaptureMetricHosts")}
                        value={formatNumber(summary.unique_hosts)}
                      />
                      <MetricCard
                        label={t("httpCaptureMetricEndpoints")}
                        value={formatNumber(summary.unique_endpoints)}
                      />
                      <MetricCard
                        label={t("httpCaptureMetricP95")}
                        value={formatMilliseconds(
                          Math.round(summary.duration_p95_ms),
                        )}
                      />
                      <MetricCard
                        label={t("httpCaptureMetricResponseBytes")}
                        value={formatBytes(summary.response_bytes)}
                      />
                    </>
                  )}
                </div>
              </section>
            )}

            {resultEntryId && (
              <div
                className="flex flex-wrap items-center gap-2 text-xs"
                role="group"
                aria-label={t("httpCaptureDiffCompareCurrent")}
              >
                <span className="text-muted-foreground">
                  {t("httpCaptureDiffCompareCurrent")}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    dispatchHttpCaptureDiff({
                      type: "setBefore",
                      id: resultEntryId,
                    })
                  }
                >
                  {t("httpCaptureDiffSetBaseline")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    dispatchHttpCaptureDiff({
                      type: "setAfter",
                      id: resultEntryId,
                    })
                  }
                >
                  {t("httpCaptureDiffSetTarget")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    dispatchHttpCorrelation({
                      type: "setSlot",
                      slot: "http",
                      id: resultEntryId,
                    })
                  }
                >
                  {t("httpCorrelationUseAsHttp")}
                </Button>
              </div>
            )}

            {captureMeta && (
              <FidelityBanner meta={captureMeta} redaction={redaction} t={t} />
            )}

            <TimelineBrush
              buckets={timeline}
              available={summary?.timeline_available ?? false}
              window={filter.window}
              onSelect={(window) => patchFilter({ window })}
              t={t}
            />

            <ProcessTreePanel tree={tree} onOpen={openById} t={t} />

            {findings.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("httpCaptureFindingsTitle")}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {findings.map((finding, index) => (
                    <div
                      key={`${finding.code}-${index}`}
                      className="flex items-start gap-2 text-sm"
                    >
                      <SeverityDot severity={finding.severity} />
                      <div className="min-w-0">
                        <code className="text-xs font-semibold">
                          {finding.code}
                        </code>
                        <p className="text-muted-foreground">
                          {finding.message}
                        </p>
                        {findingRequestIds(finding)
                          .filter((id) =>
                            allTransactions.some((row) => row.id === id),
                          )
                          .map((id) => (
                            <button
                              key={id}
                              type="button"
                              className="text-xs underline"
                              onClick={() => {
                                resetFilter();
                                openById(id);
                              }}
                            >
                              {id}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  {t("httpCaptureDiagnosticsTitle")}
                  {diagnosticIssues > 0 && (
                    <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                      {diagnosticIssues}
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DiagnosticsPanel diagnostics={diagnostics as never} />
              </CardContent>
            </Card>

            {/* H-RG5 session comparison: selection is shared with the Analysis
                Workspace entry through the httpCaptureDiff module store. */}
            <HttpCaptureComparisonPanel />

            {/* X-RG1 evidence correlation: shares its selection with the
                Analysis Workspace through the httpCorrelation module store. */}
            <HttpCorrelationPanel />
          </div>
        </Disclosure>
      )}
    </main>
  );
}

/**
 * Disclosure is the collapsible wrapper the session layer uses. The analyzer
 * grid needs vertical room, and the capture source and session summary are
 * both things an analyst sets up once and then stops looking at.
 */
function Disclosure({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-accent"
      >
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        {title}
      </button>
      {open && <div className="border-t border-border p-3">{children}</div>}
    </section>
  );
}

type Translate = (key: MessageKey) => string;

function SeverityDot({ severity }: { severity: string }): React.JSX.Element {
  const color =
    severity === "critical" || severity === "error"
      ? "bg-red-500"
      : severity === "warning"
        ? "bg-amber-500"
        : "bg-sky-500";
  return (
    <span
      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${color}`}
      aria-hidden="true"
    />
  );
}

// ── Summary scope (shared denominator) ──────────────────────────────

function ScopeBanner({
  active,
  bounded,
  shown,
  detailTotal,
  t,
}: {
  active: boolean;
  bounded: boolean;
  shown: number;
  detailTotal: number;
  t: Translate;
}): React.JSX.Element {
  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
      role="status"
    >
      <span
        className={`rounded-full px-2 py-0.5 font-medium ${
          active
            ? "bg-primary/15 text-primary"
            : "bg-muted text-muted-foreground"
        }`}
      >
        {active ? t("httpCaptureScopeSelection") : t("httpCaptureScopeSession")}
      </span>
      {active && (
        <span className="tabular-nums text-muted-foreground">
          {formatNumber(shown)} / {formatNumber(detailTotal)}
        </span>
      )}
      <span className="text-muted-foreground">
        {active
          ? t("httpCaptureScopeSelectionNote")
          : t("httpCaptureScopeSessionNote")}
      </span>
      {active && bounded && (
        <span className="text-amber-700 dark:text-amber-400">
          {t("httpCaptureScopeBoundedNote")}
        </span>
      )}
    </div>
  );
}

function ProjectionCards({
  projection,
  t,
}: {
  projection: SummaryProjection;
  t: Translate;
}): React.JSX.Element {
  return (
    <>
      <MetricCard
        label={t("httpCaptureMetricTransactions")}
        value={formatNumber(projection.transactions)}
      />
      <MetricCard
        label={t("httpCaptureMetricErrorRate")}
        value={`${(projection.errorRate * 100).toFixed(1)}%`}
      />
      <MetricCard
        label={t("httpCaptureMetricHosts")}
        value={formatNumber(projection.uniqueHosts)}
      />
      <MetricCard
        label={t("httpCaptureMetricEndpoints")}
        value={formatNumber(projection.uniqueEndpoints)}
      />
      <MetricCard
        label={t("httpCaptureMetricP95")}
        value={formatMilliseconds(Math.round(projection.durationP95Ms))}
      />
      <MetricCard
        label={t("httpCaptureMetricResponseBytes")}
        value={formatBytes(projection.responseBytes)}
      />
    </>
  );
}

// ── Fidelity / redaction banner ─────────────────────────────────────

function FidelityBanner({
  meta,
  redaction,
  t,
}: {
  meta: NonNullable<ReturnType<typeof extractCaptureMeta>>;
  redaction: ReturnType<typeof extractRedaction>;
  t: Translate;
}): React.JSX.Element {
  // The card explains its own metadata in prose. That prose is provenance-
  // dependent: a finalized live session must never be described as imported
  // foreign-tool evidence (H-RG4 S1), and the values themselves render through
  // closed EN/KO maps rather than as raw engine tokens (H-RG4 S4).
  const provenance = resolveCaptureProvenance(meta);
  const fidelityDistribution = selectCaptureFidelityDistribution(meta);
  const modeDistribution = selectCaptureModeDistribution(meta);
  const coverageDistribution = selectCaptureCoverageDistribution(meta);
  const hasDistribution =
    fidelityDistribution.length > 0 ||
    modeDistribution.length > 0 ||
    coverageDistribution.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("httpCaptureFidelityTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <Field
            label={t("httpCaptureFidelityLabel")}
            value={t(
              CAPTURE_FIDELITY_LABEL_KEYS[
                resolveCaptureFidelity(meta.fidelity)
              ],
            )}
            title={meta.fidelity}
          />
          <Field
            label={t("httpCaptureModeLabel")}
            value={t(
              CAPTURE_MODE_LABEL_KEYS[resolveCaptureMode(meta.capture_mode)],
            )}
            title={meta.capture_mode}
          />
          <Field
            label={t("httpCaptureObservationLabel")}
            value={t(
              CAPTURE_OBSERVATION_LABEL_KEYS[
                resolveCaptureObservation(meta.observation_point)
              ],
            )}
            title={meta.observation_point}
          />
          <Field label={t("httpCaptureDialectLabel")} value={meta.dialect} />
          <Field
            label={t("httpCaptureDetailStorageLabel")}
            value={t(
              CAPTURE_DETAIL_STORAGE_LABEL_KEYS[
                resolveCaptureDetailStorage(meta.detail_storage)
              ],
            )}
            title={meta.detail_storage}
          />
        </dl>
        <p className="text-xs text-muted-foreground">
          {t(CAPTURE_PROVENANCE_HINT_KEYS[provenance])}
        </p>
        {hasDistribution && (
          <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">
              {t("httpCaptureDistributionHint")}
            </p>
            <DistributionRow
              title={t("httpCaptureFidelityDistributionTitle")}
              entries={fidelityDistribution.map((entry) => ({
                key: entry.token,
                label: t(CAPTURE_FIDELITY_LABEL_KEYS[entry.token]),
                count: entry.count,
              }))}
            />
            <DistributionRow
              title={t("httpCaptureModeDistributionTitle")}
              entries={modeDistribution.map((entry) => ({
                key: entry.token,
                label: t(CAPTURE_MODE_LABEL_KEYS[entry.token]),
                count: entry.count,
              }))}
            />
            <DistributionRow
              title={t("httpCaptureCoverageDistributionTitle")}
              entries={coverageDistribution.map((entry) => ({
                key: entry.token,
                label: t(CAPTURE_COVERAGE_LABEL_KEYS[entry.token]),
                count: entry.count,
              }))}
            />
          </div>
        )}
        {meta.truncated && (
          <p
            className="rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400"
            role="status"
          >
            {t("httpCaptureTruncatedNote")}
          </p>
        )}
        <div className="rounded-md border border-border bg-muted/20 p-3">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("httpCaptureRedactionTitle")}
            </span>
            {/* A session that never reached `Stop` has no persisted summary, and
                "not recorded" must not render as "nothing matched" (H-RG4 S3). */}
            {redaction && !redaction.known ? (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {t("httpCaptureRedactionUnknownBadge")}
              </span>
            ) : redaction?.applied ? (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {formatNumber(redaction.total)} · {redaction.version}
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                {t("httpCaptureRedactionNone")}
              </span>
            )}
          </div>
          <p
            className={
              redaction && !redaction.known
                ? "text-xs text-amber-700 dark:text-amber-400"
                : "text-xs text-muted-foreground"
            }
            role={redaction && !redaction.known ? "status" : undefined}
          >
            {redaction && !redaction.known
              ? t("httpCaptureRedactionUnknown")
              : redaction?.applied
                ? t("httpCaptureRedactionApplied")
                : t("httpCaptureRedactionNone")}
          </p>
          {redaction?.known &&
            redaction.applied &&
            redaction.rules.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {redaction.rules.map((rule) => (
                  <li
                    key={rule}
                    className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px]"
                  >
                    {rule}
                    {typeof redaction.counts[rule] === "number" && (
                      <span className="ml-1 text-muted-foreground">
                        ×{redaction.counts[rule]}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  value,
  title,
}: {
  label: string;
  value: string;
  // The raw engine token behind a translated value, kept reachable on hover so
  // localizing the card does not hide what the engine actually reported.
  title?: string;
}): React.JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="truncate font-mono text-xs" title={title ?? value}>
        {value || "-"}
      </dd>
    </div>
  );
}

function DistributionRow({
  title,
  entries,
}: {
  title: string;
  entries: { key: string; label: string; count: number }[];
}): React.JSX.Element | null {
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </span>
      {entries.map((entry) => (
        <span
          key={entry.key}
          className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px]"
        >
          {entry.label}
          <span className="ml-1 font-mono text-muted-foreground">
            ×{formatNumber(entry.count)}
          </span>
        </span>
      ))}
    </div>
  );
}

// ── Timeline + brush ────────────────────────────────────────────────

function TimelineBrush({
  buckets,
  available,
  window,
  onSelect,
  t,
}: {
  buckets: HttpCaptureTimelineBucket[];
  available: boolean;
  window: TransactionFilter["window"];
  onSelect: (window: TransactionFilter["window"]) => void;
  t: Translate;
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStart = useRef<number | null>(null);
  const [drag, setDrag] = useState<{ lo: number; hi: number } | null>(null);
  // Keyboard-accessible start/end selection mirrored to the pointer brush.
  const lastBucket = Math.max(0, buckets.length - 1);
  const [range, setRange] = useState<{ lo: number; hi: number }>({
    lo: 0,
    hi: lastBucket,
  });

  useEffect(() => {
    // Reset the sliders to the full extent whenever the dataset changes or the
    // selection is cleared elsewhere.
    if (!window) setRange({ lo: 0, hi: Math.max(0, buckets.length - 1) });
  }, [window, buckets.length]);

  const maxCount = useMemo(
    () => buckets.reduce((max, bucket) => Math.max(max, bucket.count), 0),
    [buckets],
  );

  const indexAt = useCallback(
    (clientX: number): number => {
      const el = containerRef.current;
      if (!el || buckets.length === 0) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = (clientX - rect.left) / rect.width;
      return Math.max(
        0,
        Math.min(buckets.length - 1, Math.floor(ratio * buckets.length)),
      );
    },
    [buckets.length],
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (buckets.length === 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const idx = indexAt(event.clientX);
      dragStart.current = idx;
      setDrag({ lo: idx, hi: idx });
    },
    [buckets.length, indexAt],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragStart.current === null) return;
      const idx = indexAt(event.clientX);
      const start = dragStart.current;
      setDrag({ lo: Math.min(start, idx), hi: Math.max(start, idx) });
    },
    [indexAt],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragStart.current === null) return;
      const idx = indexAt(event.clientX);
      const start = dragStart.current;
      dragStart.current = null;
      const lo = Math.min(start, idx);
      const hi = Math.max(start, idx);
      setDrag(null);
      setRange({ lo, hi });
      onSelect(timelineWindow(buckets, lo, hi));
    },
    [buckets, indexAt, onSelect],
  );

  const commitRange = useCallback(
    (lo: number, hi: number) => {
      const nlo = Math.min(lo, hi);
      const nhi = Math.max(lo, hi);
      setRange({ lo: nlo, hi: nhi });
      onSelect(timelineWindow(buckets, nlo, nhi));
    },
    [buckets, onSelect],
  );

  if (!available || buckets.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("httpCaptureTimelineTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground" role="status">
            {t("httpCaptureTimelineUnavailable")}
          </p>
        </CardContent>
      </Card>
    );
  }

  const selection = drag
    ? {
        loPct: (drag.lo / buckets.length) * 100,
        hiPct: ((drag.hi + 1) / buckets.length) * 100,
      }
    : null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{t("httpCaptureTimelineTitle")}</CardTitle>
        {window && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onSelect(null)}
          >
            {t("httpCaptureClearSelection")}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <p className="mb-2 text-xs text-muted-foreground">
          {t("httpCaptureTimelineHint")}
        </p>
        <div
          ref={containerRef}
          className="relative flex h-32 cursor-col-resize touch-none items-end gap-px rounded-md border border-border bg-muted/20 p-1"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          role="group"
          aria-label={t("httpCaptureTimelineTitle")}
        >
          {selection && (
            <div
              className="pointer-events-none absolute inset-y-1 rounded-sm bg-primary/15 ring-1 ring-primary/40"
              style={{
                left: `${selection.loPct}%`,
                width: `${selection.hiPct - selection.loPct}%`,
              }}
              aria-hidden="true"
            />
          )}
          {buckets.map((bucket, index) => {
            const totalPct = maxCount > 0 ? (bucket.count / maxCount) * 100 : 0;
            const errorPct =
              bucket.count > 0 ? (bucket.errors / bucket.count) * totalPct : 0;
            return (
              <div
                key={`${bucket.start}-${index}`}
                className="relative flex min-w-0 flex-1 items-end"
                style={{ height: "100%" }}
                title={`${bucket.start} · ${bucket.count} ${t("httpCaptureTimelineRequests")} · ${bucket.errors} ${t("httpCaptureTimelineErrors")}`}
              >
                <div
                  className="w-full rounded-sm bg-primary/70"
                  style={{
                    height: `${Math.max(totalPct, bucket.count > 0 ? 4 : 0)}%`,
                  }}
                >
                  {errorPct > 0 && (
                    <div
                      className="w-full rounded-sm bg-red-500"
                      style={{
                        height: `${(errorPct / Math.max(totalPct, 1)) * 100}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
          <span>{buckets[0]?.start}</span>
          <span>{buckets[buckets.length - 1]?.end}</span>
        </div>
        {/* Keyboard-accessible equivalent of the pointer brush. */}
        <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <label className="flex flex-1 items-center gap-2 text-[11px] text-muted-foreground">
            <span className="w-10 shrink-0">
              {t("httpCaptureTimelineStart")}
            </span>
            <input
              type="range"
              min={0}
              max={lastBucket}
              value={Math.min(range.lo, lastBucket)}
              onChange={(event) =>
                commitRange(Number(event.target.value), range.hi)
              }
              aria-label={t("httpCaptureTimelineStart")}
              className="w-full"
            />
          </label>
          <label className="flex flex-1 items-center gap-2 text-[11px] text-muted-foreground">
            <span className="w-10 shrink-0">{t("httpCaptureTimelineEnd")}</span>
            <input
              type="range"
              min={0}
              max={lastBucket}
              value={Math.min(range.hi, lastBucket)}
              onChange={(event) =>
                commitRange(range.lo, Number(event.target.value))
              }
              aria-label={t("httpCaptureTimelineEnd")}
              className="w-full"
            />
          </label>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">
          {t("httpCaptureTimelineKeyboardHint")}
        </p>
        {window && (
          <p className="mt-2 text-xs text-foreground">
            <span className="font-medium">
              {t("httpCaptureTimelineSelection")}:
            </span>{" "}
            <span className="font-mono">
              {window.start} → {window.end}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ── Pseudo-process tree ─────────────────────────────────────────────

function ProcessTreePanel({
  tree,
  onOpen,
  t,
}: {
  tree: ProcessTreeNode[];
  onOpen: (id: string) => void;
  t: Translate;
}): React.JSX.Element {
  // Roots start expanded; deeper levels stay collapsed until opened.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const rootsKey = tree.map((node) => node.id).join("|");
  const initializedFor = useRef<string>("");
  if (initializedFor.current !== rootsKey) {
    initializedFor.current = rootsKey;
    // default-expand the process roots so the tree is legible at a glance
    setExpanded(new Set(tree.map((node) => node.id)));
  }

  const allNodeIds = useMemo(() => collectExpandableIds(tree), [tree]);
  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{t("httpCaptureTreeTitle")}</CardTitle>
        {tree.length > 0 && (
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setExpanded(new Set(allNodeIds))}
            >
              {t("httpCaptureTreeExpandAll")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setExpanded(new Set())}
            >
              {t("httpCaptureTreeCollapseAll")}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        <p className="mb-2 text-xs text-muted-foreground">
          {t("httpCaptureTreeHint")}
        </p>
        {tree.length === 0 ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t("httpCaptureTreeEmpty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {tree.map((node) => (
              <TreeRow
                key={node.id}
                node={node}
                depth={0}
                expanded={expanded}
                onToggle={toggle}
                onOpen={onOpen}
                t={t}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function collectExpandableIds(nodes: ProcessTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: ProcessTreeNode[]) => {
    for (const node of list) {
      if (node.children.length > 0) {
        ids.push(node.id);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return ids;
}

function TreeRow({
  node,
  depth,
  expanded,
  onToggle,
  onOpen,
  t,
}: {
  node: ProcessTreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
  t: Translate;
}): React.JSX.Element {
  const isLeaf = node.kind === "transaction";
  const isOpen = expanded.has(node.id);
  const hasChildren = node.children.length > 0;

  const handleActivate = () => {
    if (isLeaf && node.transactionId) {
      onOpen(node.transactionId);
    } else if (hasChildren) {
      onToggle(node.id);
    }
  };

  return (
    <li>
      <button
        type="button"
        onClick={handleActivate}
        className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent"
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
      >
        <span className="w-3 shrink-0 text-muted-foreground">
          {hasChildren ? (isOpen ? "▾" : "▸") : isLeaf ? "•" : ""}
        </span>
        <span
          className="min-w-0 flex-1 truncate font-medium"
          title={node.label}
        >
          {node.label}
        </span>
        {node.pseudo && node.kind === "process" && (
          <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">
            {t("httpCaptureTreePseudo")}
          </span>
        )}
        <span className="shrink-0 truncate font-mono text-[10px] text-muted-foreground">
          {node.sublabel}
        </span>
        {!isLeaf && (
          <span className="shrink-0 tabular-nums text-[10px] text-muted-foreground">
            {node.count}
            {node.errorCount > 0 && (
              <span className="ml-1 text-red-600 dark:text-red-400">
                ({node.errorCount})
              </span>
            )}
          </span>
        )}
      </button>
      {hasChildren && isOpen && (
        <ul className="flex flex-col gap-0.5">
          {node.children.map((child) => (
            <TreeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              onToggle={onToggle}
              onOpen={onOpen}
              t={t}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

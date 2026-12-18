#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { release, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { launchOwnedChrome } from "./lib/owned-chrome.mjs";

const backend = "windows_system_proxy";
const activeProxyFlags = 3;
const recoveryTimeoutMs = 15000;
const proxyFields = ["flags", "server", "bypass", "pac"];
const settingsScript = fileURLToPath(new URL("./read-windows-user-proxy.ps1", import.meta.url));
const browserSettingsScript = fileURLToPath(new URL("./read-windows-browser-proxy.ps1", import.meta.url));
const exec = promisify(execFile);

const usage = `node scripts/verify-windows-system-proxy.mjs --exe C:\\path\\archscope.exe
  [--url https://en.wikipedia.org/wiki/Main_Page] [--out output/http-system-proxy]
  [--chrome-exe C:\\path\\chrome.exe]
  [--isolated-chrome]
  [--require-bodies]
  [--inspect-stopped-ui]
Run in a Windows terminal with Node.js 22+ and an already-open Chrome window.
The default target is https://www.naver.com/.`;

export function targetURL(value, probe) {
  const url = new URL(value);
  assert(url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash,
    "--url must be an HTTPS page URL without credentials, a query, or a fragment");
  if (probe) url.searchParams.set("archscope_probe", probe);
  return url;
}

function isChrome(process) {
  return /^chrome(?:\.exe)?$/i.test(process?.name ?? "");
}

export function isCapturedNavigation(tx, target) {
  let url;
  try { url = new URL(tx?.url); } catch { return false; }
  return url.origin === target.origin && url.pathname === target.pathname &&
    url.searchParams.get("archscope_probe") === target.searchParams.get("archscope_probe") &&
    target.searchParams.has("archscope_probe") && isChrome(tx.process) &&
    tx.process.attribution === "confirmed" && tx.process.key?.pid > 0 && !!tx.process.key.startTime &&
    tx.method === "GET" && tx.statusCode === 200 && tx.state === "complete" &&
    tx.captureMode === "proxy_mitm" && Number.isFinite(tx.totalMs) && tx.totalMs >= 0;
}

export function restoredSettings(before, after) {
  return Object.fromEntries(proxyFields.map(field => [field, before[field] === after[field]]));
}

// CA removal can wait for a native Windows consent dialog after the route has
// already been restored. Observe restoration concurrently, within its original
// deadline, instead of charging operator consent time to proxy recovery.
export async function stopWithProxyRecovery(stop, observeRecovery) {
  const [session, recovery] = await Promise.all([stop(), observeRecovery()]);
  return { session, recovery };
}

// These prompts only need complete lines. Avoid opening or closing the TTY in
// raw mode: some Windows terminal hosts forbid SetConsoleMode, which can emit
// an unhandled error during readline.close() before proxy/CA cleanup runs.
export function createVerificationTerminal(input = process.stdin, output = process.stdout) {
  return createInterface({ input, output, terminal: false });
}

export const caSetupPrompt = [
  "CA 설치는 자동 팝업이 아닙니다. 이 검증 프로그램이 연 ArchScope 창에서 진행하세요.",
  "임시 CA는 ArchScope가 생성합니다. 구매한 인증서는 필요하지 않습니다.",
  "1. HTTP 캡처 화면의 '임시 캡처 CA' 상태를 클릭하거나 '캡처 설정 확인 (Review capture settings)'을 펼치세요.",
  "2. '내용을 이해했으며 캡처 제어를 활성화합니다'에 체크하세요.",
  "3. '임시 캡처 CA (Temporary capture CA)'의 'CA 설치 (Install CA)'를 누르고 '신뢰됨 (trusted)'을 확인하세요.",
  "4. Chrome의 현재 테스트 탭에서 DevTools Network의 Disable cache를 켜세요.",
  "캡처 시작은 이 프로그램이 담당합니다. 직접 시작하지 마세요.",
  "CA 설치 및 신뢰 확인이 끝나면 Enter를 누르세요. 취소하려면 N을 입력하세요. ",
].join("\n");

// An accidental Enter before the operator completes the trust setup is not a
// capture failure. Retry only the preflight; never start capture without the
// owned instance's trusted CA record and a stopped session.
export async function waitForOperatorCA(ask, readiness) {
  let attempts = 0;
  let prompt = caSetupPrompt;
  for (;;) {
    const answer = (await ask(prompt)).trim().toLowerCase();
    if (answer === "n" || answer === "no") throw new Error("운영자가 CA 설치 검증을 취소했습니다.");
    attempts++;
    const status = await readiness();
    if (status.ready) return attempts;
    prompt = `${status.reason}\n같은 ArchScope 창의 설치 상태를 확인한 후 Enter로 다시 확인하거나 N으로 취소하세요. `;
  }
}

export function isTrustedCARecord(record, now = Date.now()) {
  const status = record?.status;
  return typeof record?.certificateDer === "string" && record.certificateDer.length > 0 &&
    status?.state === "trusted" && Array.isArray(status.stores) && status.stores.includes("current-user-root") &&
    Number.isFinite(Date.parse(status.expiresAt)) && Date.parse(status.expiresAt) > now;
}

function isRestored(before, after) {
  return Object.values(restoredSettings(before, after)).every(Boolean);
}

function describeFlags(flags) {
  return {
    flags,
    proxyEnabled: Boolean(flags & 2),
    setupScriptEnabled: Boolean(flags & 4),
    autoDetect: Boolean(flags & 8),
  };
}

async function waitFor(label, timeout, read, signal, interval = 250) {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    signal?.throwIfAborted();
    const value = await read();
    if (value && performance.now() <= end) return value;
    await delay(Math.min(interval, Math.max(0, end - performance.now())), undefined, { signal });
  }
  throw new Error(label + " timed out");
}

async function exists(path) {
  try { await access(path); return true; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}

async function readSettings() {
  const source = await readFile(settingsScript, "utf8");
  const { stdout } = await exec("powershell.exe", [
    "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(source, "utf16le").toString("base64"),
  ], { timeout: 6000, windowsHide: true });
  const settings = JSON.parse(stdout);
  assert(Number.isInteger(settings.flags) &&
    proxyFields.slice(1).every(field => typeof settings[field] === "string"), "Invalid WinINet settings response");
  return settings;
}

async function controller(path, app, signal) {
  let launchError;
  app.once("error", error => { launchError = error; });
  const info = await waitFor("Desktop controller", 30000, async () => {
    if (launchError) throw launchError;
    assert(app.exitCode === null && app.signalCode === null, "Desktop exited during launch");
    try { return JSON.parse(await readFile(path, "utf8")); }
    catch (error) { if (error.code === "ENOENT") return false; throw error; }
  }, signal);
  const endpoint = new URL(info.url);
  assert(info.schemaVersion === 1 && info.pid === app.pid && /^[a-f\d]{64}$/.test(info.token)
    && endpoint.protocol === "http:" && endpoint.hostname === "127.0.0.1" && endpoint.port
    && endpoint.pathname === "/v1/control" && !endpoint.search && !endpoint.hash
    && !endpoint.username && !endpoint.password, "Unexpected controller descriptor");
  return async (command, params = {}, timeoutMs = 15000) => {
    const id = randomUUID();
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + info.token },
      body: JSON.stringify({ id, command, params }),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    assert(response.ok, "Controller HTTP status " + response.status);
    const reply = await response.json();
    assert(reply.id === id && reply.ok, command + " failed: " + (reply.error ?? "unexpected response"));
    return reply.result;
  };
}

async function terminate(app) {
  if (!app?.pid || app.exitCode !== null || app.signalCode !== null) return;
  assert(app.kill("SIGKILL"), "Could not terminate the launched ArchScope process");
  await waitFor("ArchScope process exit", 5000,
    () => app.exitCode !== null || app.signalCode !== null, undefined, 50);
}

async function closeDesktop(app) {
  if (!app?.pid || app.exitCode !== null || app.signalCode !== null) return;
  // Close the owned window so the app can remove its temporary CA on shutdown.
  const command = `$p = Get-Process -Id ${app.pid} -ErrorAction Stop; if (-not $p.CloseMainWindow()) { exit 1 }`;
  await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command],
    { timeout: 6000, windowsHide: true });
  await waitFor("ArchScope window close", 8000,
    () => app.exitCode !== null || app.signalCode !== null, undefined, 50);
}

async function sha256(path) {
  const hash = createHash("sha256");
  for await (const data of createReadStream(path)) hash.update(data);
  return hash.digest("hex");
}

async function main() {
  const { values } = parseArgs({ options: {
    exe: { type: "string" }, url: { type: "string", default: "https://www.naver.com/" },
    out: { type: "string", default: "output/http-system-proxy" }, help: { type: "boolean", short: "h" },
    "chrome-exe": { type: "string" },
    "isolated-chrome": { type: "boolean", default: false },
    "require-bodies": { type: "boolean", default: false },
    "inspect-stopped-ui": { type: "boolean", default: false },
  } });
  if (values.help) { console.log(usage); return; }
  assert(process.platform === "win32" && process.stdin.isTTY, "Use an interactive terminal on Windows");
  assert(values.exe && process.env.LOCALAPPDATA, "--exe and LOCALAPPDATA are required");
  const exe = resolve(values.exe);
  const chromeExe = values["chrome-exe"] ? await realpath(resolve(values["chrome-exe"])) : null;
  if (chromeExe) assert(basename(chromeExe).toLowerCase() === "chrome.exe", "--chrome-exe must identify an installed Chrome executable");
  assert(!values["isolated-chrome"] || chromeExe, "--isolated-chrome requires --chrome-exe");
  const site = targetURL(values.url);
  const journal = join(process.env.LOCALAPPDATA, "ArchScope", "captures", "system-proxy.json");
  const binarySha256 = await sha256(exe);
  const out = join(resolve(values.out), "system-proxy-" + randomUUID());
  await mkdir(out, { recursive: true });
  const report = {
    schemaVersion: 1, startedAt: new Date().toISOString(), platform: process.platform,
    osRelease: release(), buildCommit: null, binarySha256,
    site: site.href, recoveryTimeoutMs, baseline: null,
    navigationMode: values["isolated-chrome"] ? "owned_chrome_cdp" : chromeExe ? "chrome_cli" : "operator",
    cases: { chromeCapture: "NOT_RUN", normalStop: "NOT_RUN", forcedExit: "NOT_RUN" },
  };
  if (values["require-bodies"]) report.cases.chromeBody = "NOT_RUN";
  let stage, baseline, work, caRecord, app, control, ownedChrome, touchedProxy = false;
  const terminal = createVerificationTerminal();
  const cancel = new AbortController();
  const interrupt = () => cancel.abort(new Error("검증이 중단되었습니다."));
  terminal.on("error", error => cancel.abort(error));
  terminal.on("SIGINT", interrupt);
  process.on("SIGINT", interrupt);
  const ask = message => terminal.question(message, { signal: cancel.signal });
  const openChrome = async url => {
    if (ownedChrome) { await ownedChrome.navigate(url); return; }
    assert(chromeExe, "Automatic Chrome navigation was not requested");
    await new Promise((resolve, reject) => {
      const child = spawn(chromeExe, [url.href], { stdio: "ignore", windowsHide: true });
      child.once("error", reject);
      child.once("spawn", () => { child.unref(); resolve(); });
    });
  };

  const assertActive = async session => {
    const settings = await readSettings();
    assert(session.backend === backend && session.state === "running", "Automatic proxy capture is not running");
    assert(/^127\.0\.0\.1:[1-9]\d*$/.test(session.listenAddress) && settings.flags === activeProxyFlags
      && settings.server === session.listenAddress && await exists(journal), "Expected ArchScope loopback route and recovery journal");
    const { stdout } = await exec("powershell.exe", ["-NoProfile", "-File", browserSettingsScript], { timeout: 6000, windowsHide: true });
    assert.equal(JSON.parse(stdout).server, session.listenAddress, "Browser-facing WinHTTP proxy differs from the active listener");
    return session.listenAddress;
  };
  const restoreCheck = async startedAt => {
    const remaining = recoveryTimeoutMs - (performance.now() - startedAt);
    const settings = await waitFor("프록시 자동 복구", remaining, async () => {
      const current = await readSettings();
      return isRestored(baseline, current) && !await exists(journal) ? current : false;
    }, cancel.signal, 100);
    return { elapsedMs: Math.round(performance.now() - startedAt), matched: restoredSettings(baseline, settings) };
  };
  const confirmBrowser = async () => {
    const url = targetURL(site.href, randomUUID());
    if (chromeExe) await openChrome(url);
    if (ownedChrome) {
      assert(await ownedChrome.confirm(url), "Owned Chrome did not load an HTTP200 document after proxy recovery");
      return;
    }
    const answer = await ask(`${chromeExe ? "Chrome에 자동으로 연 테스트 페이지를 확인하세요." : "같은 Chrome에서 아래 주소를 열어 페이지를 확인하세요."}\n${url.href}\n정상 표시되면 y를 입력하세요 [y/N] `);
    assert(answer.trim().toLowerCase() === "y", "Chrome에서 복구 후 페이지 표시가 확인되지 않았습니다.");
  };
  const start = async () => {
    cancel.signal.throwIfAborted();
    const ownedIds = ownedChrome ? await ownedChrome.processIds() : null;
    const chrome = (await control("processes")).filter(process =>
      isChrome(process) && process.key?.pid > 0 && process.key.startTime);
    const selected = ownedIds ? chrome.filter(process => ownedIds.includes(process.key.pid)) : chrome;
    assert(selected.length > 0, "먼저 Chrome을 열어 두세요.");
    touchedProxy = true;
    return control("start", { backend, processScope: "selected",
      allowedProcesses: selected.map(process => process.key), captureBodies: values["require-bodies"] });
  };

  try {
    assert(!await exists(journal), "이전 자동 프록시 복구 기록이 남아 있습니다. 먼저 그 세션을 종료하거나 복구하세요.");
    baseline = await readSettings();
    assert((baseline.flags & 6) === 0, "활성 프록시 서버나 PAC가 있는 환경에서는 자동 프록시 검증을 시작할 수 없습니다.");
    report.baseline = describeFlags(baseline.flags);
    work = await mkdtemp(join(tmpdir(), "archscope-system-proxy-check-"));
    if (values["isolated-chrome"]) ownedChrome = await launchOwnedChrome(chromeExe, join(work, "chrome-profile"));
    const descriptor = join(work, "control.json");
    caRecord = join(work, ".archscope-captures", "ca-trust.json");
    app = spawn(exe, ["--automation-descriptor", descriptor], { stdio: "ignore" });
    control = await controller(descriptor, app, cancel.signal);
    const capabilities = await control("capabilities");
    report.buildCommit = capabilities.buildCommit;
    if (values["require-bodies"]) assert(capabilities.contract?.bodyCaptureAvailable, "SEC-10 body capture is unavailable; no policy override is permitted");
    assert(capabilities.backends?.some(item => item.name === backend && item.available),
      "자동 Windows 프록시가 포함된 ArchScope 빌드가 필요합니다.");
    assert((await control("processes")).some(isChrome), "먼저 Chrome을 열어 두세요.");

    report.preflight = {chromeDetected: true, caRecordTrusted: false};
    const askCA = message => ask(ownedChrome ? message.replace("4. Chrome의 현재 테스트 탭에서 DevTools Network의 Disable cache를 켜세요.", "4. 별도 테스트 Chrome의 Disable cache는 검증기가 자동으로 설정합니다.") : message);
    report.preflight.caConfirmationAttempts = await waitForOperatorCA(askCA, async () => {
      const current = await control("status");
      if (["starting", "running", "stopping"].includes(current?.state)) {
        return {ready: false, reason: "캡처가 실행 중입니다. 이 검증용 창에서 정상 중지한 뒤 CA를 설치하세요. 직접 시작하지 마세요."};
      }
      try {
        const record = JSON.parse(await readFile(caRecord, "utf8"));
        if (isTrustedCARecord(record)) return {ready: true};
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      return {ready: false, reason: "테스트 인스턴스의 신뢰된 임시 CA 기록이 아직 없습니다. 안전 안내 체크 후 CA 설치를 누르고 '신뢰됨' 상태를 확인하세요."};
    });
    report.preflight.caRecordTrusted = true;
    if (ownedChrome) {
      // Warm the owned network process before selecting exact PID/start keys.
      // This avoids selecting a browser shell before its network service exists.
      await openChrome(site);
      assert(await ownedChrome.confirm(site), "Owned Chrome baseline HTTP200 page failed before capture");
      report.chromeBaseline = ownedChrome.observation();
    }
    stage = "chromeCapture";
    const normal = await start();
    const activeAddress = await assertActive(normal);
    const probe = randomUUID();
    const target = targetURL(site.href, probe);
    console.log(`${ownedChrome ? "별도 Chrome 프로필에서 캐시를 끄고 아래 URL로 이동합니다." : chromeExe ? "Chrome 실행기를 통해 아래 테스트 URL을 자동으로 엽니다." : "이미 열려 있는 Chrome 주소창에 아래 URL을 입력하세요."}\n${target.href}`);
    if (chromeExe) await openChrome(target);
    try {
      const captured = await waitFor("Chrome HTTPS 요청 캡처", 90000, async () => {
        const page = await control("list", { sessionId: normal.sessionId, limit: 50,
          filter: { method: "GET", statusCode: 200, query: probe, searchFields: ["url"] } });
        return page.items.find(item => isCapturedNavigation(item.transaction, target))?.transaction;
      }, cancel.signal, 400);
      const detail = await control("detail", { sessionId: normal.sessionId, id: captured.id });
      assert(isCapturedNavigation(detail, target) && detail.request?.headers?.length > 0 &&
        detail.response?.headers?.length > 0, "Chrome 요청의 헤더나 타이밍을 확인할 수 없습니다.");
      report.capture = {
        sessionId: normal.sessionId, transactionId: detail.id, chromePid: detail.process.key.pid,
        method: detail.method, statusCode: detail.statusCode, httpVersion: detail.httpVersion,
        totalMs: detail.totalMs, requestHeaders: detail.request.headers.length,
        responseHeaders: detail.response.headers.length, activeAddress,
        responseBody: { storage: detail.response.bodyStorage, encoding: detail.response.bodyEncoding ?? "",
          transferredBytes: detail.response.transferSize, decodedBytes: detail.response.bodyDecoded,
          previewBytes: Buffer.byteLength(detail.response.bodyPreview ?? ""),
          previewSha256: createHash("sha256").update(detail.response.bodyPreview ?? "").digest("hex") },
      };
      report.cases.chromeCapture = "PASS";
      if (values["require-bodies"]) {
        report.cases.chromeBody = ["inline", "truncated"].includes(detail.response.bodyStorage) && detail.response.bodyPreview?.length > 0 ? "PASS" : "FAIL";
      }
    } catch (error) {
      cancel.signal.throwIfAborted();
      report.cases.chromeCapture = "FAIL";
      report.captureError = error.message;
      console.error("Chrome 캡처 검증 실패. 프록시 복구를 확인합니다. " + error.message);
    }

    stage = "normalStop";
    let endedAt = performance.now();
    console.log("정상 중지 중 테스트 CA를 제거합니다. Windows '루트 인증서 저장소' 삭제 확인이 나타나면 해당 테스트 CA의 예(Y)를 직접 누르세요. 프록시 복구는 별도의 원래 15초 제한으로 확인합니다.");
    const normalEnd = await stopWithProxyRecovery(
      () => control("stop", { sessionId: normal.sessionId }, 180000),
      async () => {
        const recovery = await restoreCheck(endedAt);
        // Keep independently measured recovery even if native CA consent
        // outlasts the control request. The stop case still fails normally.
        report.normalStop = recovery;
        return recovery;
      },
    );
    const stopped = normalEnd.session;
    report.normalStop = normalEnd.recovery;
    report.normalStop.stopIncludingCAConsentMs = Math.round(performance.now() - endedAt);
    assert(stopped.state === "finalized", "정상 중지 후 세션이 finalized 상태가 아닙니다.");
    assert(!await exists(caRecord), "정상 중지 후 테스트용 CA 기록이 남았습니다.");
    if (report.capture) {
      const stored = await control("detail", { sessionId: normal.sessionId, id: report.capture.transactionId });
      assert(isCapturedNavigation(stored, target) && stored.request?.headers?.length > 0 &&
        stored.response?.headers?.length > 0, "저장된 Chrome 요청 또는 헤더를 다시 읽을 수 없습니다.");
      report.normalStop.savedRequestVerified = true;
      if (values["require-bodies"]) {
        assert.equal(createHash("sha256").update(stored.response.bodyPreview ?? "").digest("hex"), report.capture.responseBody.previewSha256, "Saved Chrome body differs from its captured preview");
        report.normalStop.savedBodyVerified = true;
      }
    }
    await confirmBrowser();
    report.normalStop.chromePageConfirmed = true;
    if (ownedChrome) report.normalStop.browser = ownedChrome.observation();
    report.cases.normalStop = "PASS";

    if (values["inspect-stopped-ui"]) {
      const answer = await ask("중지 후 실제 ArchScope 창의 CA 표시가 '미설치'로 갱신됐는지 확인하고 y를 입력하세요 [y/N] ");
      assert.equal(answer.trim().toLowerCase(), "y", "Native stopped UI CA status was not confirmed");
      report.normalStop.nativeCAAbsentLabelConfirmed = true;
    }

    stage = "forcedExit";
    const force = await start();
    report.forcedExit = { activeAddress: await assertActive(force), desktopPid: app.pid };
    endedAt = performance.now();
    await terminate(app);
    Object.assign(report.forcedExit, await restoreCheck(endedAt));
    await confirmBrowser();
    report.forcedExit.chromePageConfirmed = true;
    if (ownedChrome) report.forcedExit.browser = ownedChrome.observation();
    report.cases.forcedExit = "PASS";
  } catch (error) {
    if (stage) report.cases[stage] = "FAIL";
    if (ownedChrome) report.chromeObservation = ownedChrome.observation();
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    // A console failure must not prevent restoring the user proxy or removing
    // the test CA. Preserve the failure, then still attempt the cleanup.
    try { terminal.close(); }
    catch (error) { report.error ??= error.message; process.exitCode = 1; }
    if (ownedChrome) await ownedChrome.close().catch(error => { report.cleanupError = error.message; process.exitCode = 1; });
    try {
      if (app?.pid && app.exitCode === null && app.signalCode === null) {
        if (control) {
          const session = await control("status", {}).catch(() => null);
          if (session?.state === "running" && session.backend === backend) {
            await control("stop", { sessionId: session.sessionId }).catch(() => {});
          }
        }
        await closeDesktop(app).catch(async error => {
          if (caRecord && await exists(caRecord)) throw error;
          await terminate(app);
        });
      }
      if (touchedProxy && baseline) {
        await waitFor("테스트 정리 후 프록시 설정 확인", recoveryTimeoutMs, async () => {
          return isRestored(baseline, await readSettings()) && !await exists(journal);
        });
      }
    } catch (error) {
      report.cleanupError = error.message;
      process.exitCode = 1;
    }
    if (caRecord && await exists(caRecord)) {
      report.cleanupError ??= "ArchScope에서 테스트용 CA를 제거하세요. 복구용 프로필을 보존했습니다.";
      report.localCleanupProfile = work;
      process.exitCode = 1;
    } else if (work && (!app?.pid || app.exitCode !== null || app.signalCode !== null)) {
      await rm(work, { recursive: true, force: true, maxRetries: 5 }).catch(error => {
        report.cleanupError ??= error.message;
        process.exitCode = 1;
      });
    }
    process.off("SIGINT", interrupt);
    report.passed = !report.error && !report.cleanupError && Object.values(report.cases).every(value => value === "PASS");
    if (!report.passed) process.exitCode = 1;
    const resultPath = join(out, "result.json");
    await writeFile(resultPath, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    console.log(JSON.stringify({ passed: report.passed, cases: report.cases, error: report.error,
      captureError: report.captureError, cleanupError: report.cleanupError, resultPath }, null, 2));
  }
}

if (process.argv[1] && await realpath(process.argv[1]).catch(() => null) === fileURLToPath(import.meta.url)) {
  await main();
}

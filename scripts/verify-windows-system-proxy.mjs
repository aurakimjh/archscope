#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { release, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const backend = "windows_system_proxy";
const activeProxyFlags = 3;
const recoveryTimeoutMs = 15000;
const proxyFields = ["flags", "server", "bypass", "pac"];
const settingsScript = fileURLToPath(new URL("./read-windows-user-proxy.ps1", import.meta.url));
const exec = promisify(execFile);

const usage = `node scripts/verify-windows-system-proxy.mjs --exe C:\\path\\archscope.exe
  [--url https://en.wikipedia.org/wiki/Main_Page] [--out output/http-system-proxy]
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
  return async (command, params = {}) => {
    const id = randomUUID();
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + info.token },
      body: JSON.stringify({ id, command, params }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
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
  } });
  if (values.help) { console.log(usage); return; }
  assert(process.platform === "win32" && process.stdin.isTTY, "Use an interactive terminal on Windows");
  assert(values.exe && process.env.LOCALAPPDATA, "--exe and LOCALAPPDATA are required");
  const exe = resolve(values.exe);
  const site = targetURL(values.url);
  const journal = join(process.env.LOCALAPPDATA, "ArchScope", "captures", "system-proxy.json");
  const binarySha256 = await sha256(exe);
  const out = join(resolve(values.out), "system-proxy-" + randomUUID());
  await mkdir(out, { recursive: true });
  const report = {
    schemaVersion: 1, startedAt: new Date().toISOString(), platform: process.platform,
    osRelease: release(), buildCommit: null, binarySha256,
    site: site.href, recoveryTimeoutMs, baseline: null,
    cases: { chromeCapture: "NOT_RUN", normalStop: "NOT_RUN", forcedExit: "NOT_RUN" },
  };
  let stage, baseline, work, caRecord, app, control, touchedProxy = false;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const cancel = new AbortController();
  const interrupt = () => cancel.abort(new Error("검증이 중단되었습니다."));
  terminal.on("SIGINT", interrupt);
  process.on("SIGINT", interrupt);
  const ask = message => terminal.question(message, { signal: cancel.signal });

  const assertActive = async session => {
    const settings = await readSettings();
    assert(session.backend === backend && session.state === "running", "Automatic proxy capture is not running");
    assert(/^127\.0\.0\.1:[1-9]\d*$/.test(session.listenAddress) && settings.flags === activeProxyFlags
      && settings.server === session.listenAddress && await exists(journal), "Expected ArchScope loopback route and recovery journal");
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
    const answer = await ask(`같은 Chrome에서 아래 주소를 열어 페이지를 확인하세요.\n${url.href}\n정상 표시되면 y를 입력하세요 [y/N] `);
    assert(answer.trim().toLowerCase() === "y", "Chrome에서 복구 후 페이지 표시가 확인되지 않았습니다.");
  };
  const start = async () => {
    cancel.signal.throwIfAborted();
    const chrome = (await control("processes")).filter(process =>
      isChrome(process) && process.key?.pid > 0 && process.key.startTime);
    assert(chrome.length > 0, "먼저 Chrome을 열어 두세요.");
    touchedProxy = true;
    return control("start", { backend, processScope: "selected",
      allowedProcesses: chrome.map(process => process.key), captureBodies: false });
  };

  try {
    assert(!await exists(journal), "이전 자동 프록시 복구 기록이 남아 있습니다. 먼저 그 세션을 종료하거나 복구하세요.");
    baseline = await readSettings();
    assert((baseline.flags & 6) === 0, "활성 프록시 서버나 PAC가 있는 환경에서는 자동 프록시 검증을 시작할 수 없습니다.");
    report.baseline = describeFlags(baseline.flags);
    work = await mkdtemp(join(tmpdir(), "archscope-system-proxy-check-"));
    const descriptor = join(work, "control.json");
    caRecord = join(work, ".archscope-captures", "ca-trust.json");
    app = spawn(exe, ["--automation-descriptor", descriptor], { stdio: "ignore" });
    control = await controller(descriptor, app, cancel.signal);
    const capabilities = await control("capabilities");
    report.buildCommit = capabilities.buildCommit;
    assert(capabilities.backends?.some(item => item.name === backend && item.available),
      "자동 Windows 프록시가 포함된 ArchScope 빌드가 필요합니다.");
    assert((await control("processes")).some(isChrome), "먼저 Chrome을 열어 두세요.");

    stage = "chromeCapture";
    await ask("ArchScope의 캡처 설정에서 CA를 설치하고 신뢰 상태를 확인하세요. Chrome은 기존 창을 유지하고 DevTools Network의 Disable cache를 켜세요. 준비되면 Enter를 누르세요. ");
    assert(await exists(caRecord), "테스트 인스턴스에 설치된 캡처 CA를 확인할 수 없습니다.");
    const normal = await start();
    const activeAddress = await assertActive(normal);
    const probe = randomUUID();
    const target = targetURL(site.href, probe);
    console.log(`이미 열려 있는 Chrome 주소창에 아래 URL을 입력하세요.\n${target.href}`);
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
      };
      report.cases.chromeCapture = "PASS";
    } catch (error) {
      cancel.signal.throwIfAborted();
      report.cases.chromeCapture = "FAIL";
      report.captureError = error.message;
      console.error("Chrome 캡처 검증 실패. 프록시 복구를 확인합니다. " + error.message);
    }

    stage = "normalStop";
    let endedAt = performance.now();
    const stopped = await control("stop", { sessionId: normal.sessionId });
    report.normalStop = await restoreCheck(endedAt);
    assert(stopped.state === "finalized", "정상 중지 후 세션이 finalized 상태가 아닙니다.");
    assert(!await exists(caRecord), "정상 중지 후 테스트용 CA 기록이 남았습니다.");
    if (report.capture) {
      const stored = await control("detail", { sessionId: normal.sessionId, id: report.capture.transactionId });
      assert(isCapturedNavigation(stored, target) && stored.request?.headers?.length > 0 &&
        stored.response?.headers?.length > 0, "저장된 Chrome 요청 또는 헤더를 다시 읽을 수 없습니다.");
      report.normalStop.savedRequestVerified = true;
    }
    await confirmBrowser();
    report.normalStop.chromePageConfirmed = true;
    report.cases.normalStop = "PASS";

    stage = "forcedExit";
    const force = await start();
    report.forcedExit = { activeAddress: await assertActive(force), desktopPid: app.pid };
    endedAt = performance.now();
    await terminate(app);
    Object.assign(report.forcedExit, await restoreCheck(endedAt));
    await confirmBrowser();
    report.forcedExit.chromePageConfirmed = true;
    report.cases.forcedExit = "PASS";
  } catch (error) {
    if (stage) report.cases[stage] = "FAIL";
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    terminal.close();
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

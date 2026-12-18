#!/usr/bin/env node
// Run on Windows with Node 22+ and a production Wails build using -tags t581e2e.
// node scripts/verify-http-desktop.mjs --exe <archscope.exe> --out <evidence-dir> [--metadata-only]
// Default requires bodies/SEC-10. Metadata-only is an explicit narrower test,
// never a claim that body recording is available or qualified.
// The existing t581e2e build tag exposes WebView2 debugging only on loopback.
import assert from "node:assert/strict";
import { fork, spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv.includes("--fixture-client")) {
  process.on("message", ({ proxy, target, value }) => {
    const address = new URL("http://" + proxy);
    const outgoing = request({
      host: address.hostname, port: address.port, path: target, method: "POST",
      headers: { "Content-Type": "text/plain", "Content-Length": Buffer.byteLength(value) },
    }, (response) => {
      response.resume();
      response.on("end", () => process.send({ ok: response.statusCode === 200 }));
    });
    outgoing.setTimeout(10000, () => outgoing.destroy(new Error("fixture timed out")));
    outgoing.on("error", (error) => process.send({ ok: false, error: error.message }));
    outgoing.end(value);
  });
  process.send({ ready: true });
} else {
  await verify();
}

async function verify() {
  assert.equal(process.platform, "win32", "T-603 requires a native Windows run");
  const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
  assert(process.argv.includes("--exe"), "--exe is required");
  const metadataOnly = process.argv.includes("--metadata-only");
  const output = resolve(process.argv.includes("--out") ? arg("--out") : "output/http-desktop");
  const executable = resolve(arg("--exe"));
  await mkdir(output, { recursive: true });
  const origin = createServer(async (incoming, response) => {
    for await (const _chunk of incoming) { /* Drain the synthetic request. */ }
    response.setHeader("Content-Type", "application/json");
    response.setHeader("X-Fixture", incoming.url);
    response.end(JSON.stringify({ fixture: incoming.url }));
  });
  origin.listen(0, "127.0.0.1");
  await once(origin, "listening");
  const target = "http://127.0.0.1:" + origin.address().port;
  const workers = [];
  let profile;
  let app;
  let cdp;
  let captureStarted = false;
  const evidence = { platform: process.platform, backend: "explicit_proxy", processScope: "selected", bodyQualification: "NOT_RUN", requestedMode: metadataOnly ? "metadata_only" : "body_required", checks: [], passed: false };
  try {
    for (let index = 0; index < 2; index++) {
      const worker = fork(fileURLToPath(import.meta.url), ["--fixture-client"], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
      workers.push(worker);
      const [ready] = await once(worker, "message");
      assert(ready.ready);
    }
    // Bind a temporary port before launching so each run chooses a fresh endpoint.
    const probe = createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const debugPort = probe.address().port;
    await new Promise((done) => probe.close(done));
    // A descriptor opens the HTTP page and isolates the Wails profile and captures.
    profile = await mkdtemp(join(tmpdir(), "archscope-http-desktop-"));
    app = spawn(executable, ["--automation-descriptor", join(profile, "controller.json")], {
      env: { ...process.env, ARCHSCOPE_E2E_CDP_PORT: String(debugPort) },
      stdio: "ignore",
    });
    app.on("error", (error) => { evidence.launchError = error.message; });
    const targets = await waitFor(async () => {
      const response = await fetch("http://127.0.0.1:" + debugPort + "/json");
      return (await response.json()).find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
    });
    cdp = await connect(targets.webSocketDebuggerUrl);
    const evaluate = async (body) => {
      const result = await cdp("Runtime.evaluate", {
        expression: "(async () => {" + body + "})()", awaitPromise: true, returnByValue: true,
      });
      const exception = result.exceptionDetails;
      assert(!exception, exception?.exception?.description ?? exception?.text);
      return result.result.value;
    };
    const click = (name) => evaluate(`
      const button=[...document.querySelectorAll("main.http-workspace button")].find(b=>b.textContent.trim()===${JSON.stringify(name)} && !b.disabled && b.getClientRects().length);
      if(!button) throw new Error("Missing enabled command "+${JSON.stringify(name)});
      button.click();
    `);
    const check = async (name, body) => {
      try {
        await waitFor(() => evaluate(body));
      } catch (error) {
        throw new Error(`${name}: ${error.message}`, { cause: error });
      }
      evidence.checks.push(name);
    };
    const screenshot = async (name) => {
      const { data } = await cdp("Page.captureScreenshot", { format: "png" });
      await writeFile(resolve(output, name + ".png"), Buffer.from(data, "base64"));
    };
    await check("live capture loaded", "return !!document.querySelector('.tool-pane[data-route=http_capture] .http-live-panel');");
    if (await evaluate("return document.documentElement.lang !== 'en';")) {
      await evaluate("localStorage.setItem('archscope.profiler.locale', 'en');");
      await cdp("Page.reload");
    }
    await check("English HTTP workspace ready", `
      return document.documentElement.lang === "en" &&
        !!document.querySelector('.http-live-panel option[value="explicit_proxy"]:not(:disabled)');
    `);
    await screenshot("idle");
    const bodyAvailable = await evaluate(`
      const capture = document.querySelector(".http-live-panel");
      const options = capture.querySelector(".http-capture-options");
      options.open = true;
      for (const value of ${JSON.stringify([evidence.backend, evidence.processScope])}) {
        const option = capture.querySelector('select option[value="' + value + '"]:not(:disabled)');
        if (!option || option.parentElement.disabled) throw new Error("Unavailable capture option: " + value);
        option.parentElement.value = value;
        option.parentElement.dispatchEvent(new Event("change", { bubbles: true }));
      }
      for (const text of ["I understand and want to enable capture controls."]) {
        const label = [...options.querySelectorAll("label")].find(label => label.textContent.includes(text));
        const input = label?.querySelector('input[type="checkbox"]:not(:disabled)');
        if (!input) throw new Error("Required capture checkbox unavailable: " + text);
        if (!input.checked) input.click();
      }
      const bodyLabel = [...options.querySelectorAll("label")].find(label => label.textContent.includes("Capture request and response bodies"));
      const bodyInput = bodyLabel?.querySelector('input[type="checkbox"]:not(:disabled)');
      if (bodyInput && !${metadataOnly} && !bodyInput.checked) bodyInput.click();
      if (bodyInput && ${metadataOnly} && bodyInput.checked) bodyInput.click();
      return !!bodyInput;
    `);
    evidence.bodyCaptureAvailable = bodyAvailable;
    if (!metadataOnly && !bodyAvailable) {
      evidence.bodyQualification = "NOT_RUN_SEC10_UNAVAILABLE";
      throw new Error("Body capture is unavailable: required SEC-10 preflight was not met; no policy change attempted");
    }
    await check("manual proxy and selected process scope", `
      return ["explicit_proxy", "selected"].every(value =>
        document.querySelector('.http-live-panel select option[value="' + value + '"]')?.selected
      );
    `);
    for (const worker of workers) {
      await check("selectable fixture process " + worker.pid, `
        return [...document.querySelectorAll(".http-live-panel fieldset label")].some(label => label.textContent.includes("[${worker.pid}]"));
      `);
      await evaluate(`
        const label = [...document.querySelectorAll(".http-live-panel fieldset label")].find(label => label.textContent.includes("[${worker.pid}]"));
        const input = label?.querySelector('input[type="checkbox"]:not(:disabled)');
        if (!input) throw new Error("Fixture process checkbox unavailable");
        if (!input.checked) input.click();
      `);
    }
    await check("ready to record both fixture processes", `
      const panel = document.querySelector(".http-live-panel");
      return ${JSON.stringify(workers.map((worker) => worker.pid))}.every(pid =>
        [...panel.querySelectorAll("fieldset label")].some(label =>
          label.textContent.includes("[" + pid + "]") && label.querySelector('input[type="checkbox"]')?.checked
        )
      ) && [...panel.querySelectorAll("button")].some(button => button.textContent.trim() === "Start capture" && !button.disabled);
    `);
    await click("Start capture");
    captureStarted = true;
    const readProxy = `
      return [...document.querySelectorAll(".http-live-panel .http-capture-actions span")]
        .map(label => label.textContent.trim())
        .find(text => /^proxy:\\/\\/127\\.0\\.0\\.1:[1-9]\\d*$/.test(text))?.slice("proxy://".length);
    `;
    await check("manual proxy listening on loopback", readProxy);
    await evaluate("document.querySelector('.http-live-panel .http-capture-options').open = false;");
    const proxy = await evaluate(readProxy);
    await check("process list collapses while recording", `
      const list = document.querySelector('[data-process-list]');
      return list.querySelector('button[aria-expanded="false"]') && !list.querySelector('input[type="search"]');
    `);
    await click("Show process list");
    await check("recording process inspection stays locked", `
      const list = document.querySelector('[data-process-list]');
      return list.querySelector('input[type="search"]') &&
        list.querySelector('[data-selected-process-count="2"]') &&
        [...list.querySelectorAll('input[type="checkbox"]')].every(input => input.disabled);
    `);
    await click("Hide process list");
    const send = async (index, path) => {
      const response = once(workers[index], "message");
      workers[index].send({ proxy, target: target + path, value: "synthetic-" + index });
      const [result] = await response;
      assert(result.ok, result.error);
    };
    const selectRequest = (path) => evaluate(`
      const row=[...document.querySelectorAll("tbody tr")].find(r=>r.querySelector("td[title]") && [...r.querySelectorAll("td")].some(c=>c.textContent.trim()===${JSON.stringify(path)}));
      if(!row) throw new Error("Request row unavailable");
      row.click();
    `);
    await send(0, "/fixture-a");
    await check("first request", "return [...document.querySelectorAll('tbody td')].some(c=>c.textContent.trim()==='/fixture-a');");
    await selectRequest("/fixture-a");
    await click("Headers");
    await check("selected headers", "return document.querySelector('[role=tabpanel]')?.textContent.includes('X-Fixture');");
    if (!metadataOnly) {
      await click("Body");
      await check("selected body", "return document.querySelector('[role=tabpanel]')?.textContent.includes('/fixture-a');");
    }
    await send(1, "/fixture-b");
    await check("selection stable during capture", "return document.querySelector('[role=tabpanel]')?.textContent.includes('/fixture-a') && [...document.querySelectorAll('tbody td')].some(c=>c.textContent.trim()==='/fixture-b');");
    await screenshot("recording-selected");
    const geometry = await evaluate(`
      // Tab contents can exceed the pane and scroll. Measure the visible split
      // pane, rather than mistaking its scrollable content for viewport overflow.
      const panel=document.querySelector('[data-http-detail]').getBoundingClientRect();
      const grid=document.querySelector('[data-http-grid]').getBoundingClientRect();
      const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes('/fixture-a')).getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,panelTop:panel.top,panelBottom:panel.bottom,panelHeight:panel.height,gridTop:grid.top,gridBottom:grid.bottom,rowTop:row.top,rowBottom:row.bottom};
    `);
    evidence.geometry = geometry;
    assert(geometry.rowTop >= geometry.gridTop && geometry.rowBottom <= geometry.gridBottom &&
      geometry.panelHeight >= 160 && geometry.panelBottom <= geometry.height, "grid and detail pane must fit together");
    await evaluate(`
      const selector=document.querySelector('.http-live-analyzer select[aria-label="Process"]');
      selector.value=[...selector.options].find(o=>o.textContent.includes("[${workers[0].pid}]")).value;
      selector.dispatchEvent(new Event("change",{bubbles:true}));
    `);
    await check("process-scoped display", `
      const cells = [...document.querySelectorAll(".http-live-analyzer tbody td")].map(cell => cell.textContent.trim());
      return cells.includes("/fixture-a") && !cells.includes("/fixture-b");
    `);
    await evaluate(`
      const selector=document.querySelector('.http-live-analyzer select[aria-label="Process"]');
      selector.value="";
      selector.dispatchEvent(new Event("change",{bubbles:true}));
    `);
    await check("both processes visible after clearing the filter", `
      const cells = [...document.querySelectorAll(".http-live-analyzer tbody td")].map(cell => cell.textContent.trim());
      return cells.includes("/fixture-a") && cells.includes("/fixture-b");
    `);
    await selectRequest("/fixture-b");
    if (!metadataOnly) {
      await click("Body");
      await check("second process body", "return document.querySelector('[role=tabpanel]')?.textContent.includes('/fixture-b');");
    } else {
      await click("Headers");
      await check("second process headers", "return document.querySelector('[role=tabpanel]')?.textContent.includes('/fixture-b');");
    }
    await click("Stop capture");
    await check("stopped inspection available", "return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Load finalized analysis'&&!b.disabled);");
    captureStarted = false;
    await screenshot("stopped-selected");
    await click("Load finalized analysis");
    await check("finalized grid", `
      return !document.querySelector(".http-live-analyzer") &&
        [...document.querySelectorAll("main.http-workspace section[aria-label] tbody td")].some(cell => cell.textContent.trim() === "/fixture-a");
    `);
    await selectRequest("/fixture-a");
    await click("Headers");
    await check("reopened selected detail", "return document.querySelector('[role=tabpanel]')?.textContent.includes('X-Fixture');");
    await screenshot("finalized-selected");
    evidence.bodyQualification = metadataOnly ? "NOT_RUN" : "PASS";
    evidence.passed = true;
  } catch (error) {
    evidence.error = error.stack;
    process.exitCode = 1;
  } finally {
    if (captureStarted && cdp) {
      await cdp("Runtime.evaluate", { expression: '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Stop capture")?.click()' }).catch(() => {});
      await waitFor(async () => {
        const result = await cdp("Runtime.evaluate", {
          expression: '[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Load finalized analysis"&&!b.disabled)',
          returnByValue: true,
        });
        return result.result.value;
      }).catch((error) => { evidence.cleanupError = error.message; });
    }
    cdp?.close();
    for (const worker of workers) worker.kill();
    try {
      if (app?.pid && app.exitCode === null && app.signalCode === null) {
        const closed = once(app, "exit", { signal: AbortSignal.timeout(5000) });
        app.kill();
        await closed;
      }
      if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      evidence.cleanupError = error.message;
      evidence.passed = false;
      process.exitCode = 1;
    }
    origin.closeAllConnections();
    origin.close();
    await writeFile(resolve(output, "result.json"), JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify(evidence, null, 2));
  }
}

async function waitFor(read) {
  const deadline = Date.now() + 20000;
  let last;
  while (Date.now() < deadline) {
    try { const value = await read(); if (value) return value; } catch (error) { last = error; }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw last ?? new Error("Desktop state timed out");
}

async function connect(url) {
  assert(new URL(url).hostname === "127.0.0.1" || new URL(url).hostname === "localhost", "CDP must be loopback");
  const socket = new WebSocket(url);
  await once(socket, "open");
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const call = pending.get(message.id);
    if (!call) return;
    clearTimeout(call.timer);
    pending.delete(message.id);
    if (message.error) call.reject(new Error(JSON.stringify(message.error)));
    else call.resolve(message.result);
  });
  const call = (method, params = {}) => new Promise((resolveCall, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + " timed out")); }, 20000);
    pending.set(id, { resolve: resolveCall, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  call.close = () => socket.close();
  return call;
}

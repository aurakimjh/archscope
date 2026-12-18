import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough, Writable } from "node:stream";
import { caSetupPrompt, createVerificationTerminal, isCapturedNavigation, isTrustedCARecord, restoredSettings, stopWithProxyRecovery, targetURL, waitForOperatorCA } from "./verify-windows-system-proxy.mjs";

test("proxy recovery is observed while stop waits for Windows CA removal consent", { timeout: 1000 }, async () => {
  let approveRemoval;
  const result = await stopWithProxyRecovery(
    () => new Promise(resolve => { approveRemoval = () => resolve({ state: "finalized" }); }),
    async () => { assert(approveRemoval); approveRemoval(); return { elapsedMs: 20, matched: true }; },
  );
  assert.equal(result.session.state, "finalized");
  assert.equal(result.recovery.elapsedMs, 20);
});

test("matching proxy settings cannot conceal a CA removal failure", async () => {
  await assert.rejects(stopWithProxyRecovery(async () => { throw Error("CA removal refused"); }, async () => ({ matched: true })), /CA removal refused/);
});

test("a finalized session cannot conceal a proxy recovery failure", async () => {
  await assert.rejects(stopWithProxyRecovery(async () => ({ state: "finalized" }), async () => { throw Error("original recovery deadline"); }), /original recovery deadline/);
});

test("operator prompts work without changing Windows console raw mode", async () => {
  const input = new PassThrough();
  input.isTTY = true;
  input.setRawMode = () => { throw new Error("SetConsoleMode denied"); };
  let transcript = "";
  const output = new Writable({ write(chunk, _encoding, done) { transcript += chunk.toString(); done(); } });
  output.isTTY = true;
  const terminal = createVerificationTerminal(input, output);
  try {
    const answer = terminal.question("Confirm restoration [y/N] ");
    input.write("y\r\n");
    assert.equal(await answer, "y");
    assert.match(transcript, /Confirm restoration/);
  } finally {
    terminal.close();
    input.destroy();
    output.end();
  }
});

test("operator CA instructions point to the collapsed settings and trust controls before starting capture", () => {
  const steps = ["캡처 설정 확인", "내용을 이해했으며 캡처 제어를 활성화합니다", "CA 설치 (Install CA)", "신뢰됨 (trusted)", "Disable cache", "직접 시작하지 마세요", "Enter를 누르세요"];
  let previous = -1;
  for (const step of steps) {
    const position = caSetupPrompt.indexOf(step);
    assert(position > previous, `Missing or misordered CA setup step: ${step}`);
    previous = position;
  }
  assert.match(caSetupPrompt, /자동 팝업이 아닙니다/);
});

test("CA preflight retries missing or running setup and supports explicit cancellation", async () => {
  const prompts = [];
  const statuses = [{ready: false, reason: "CA missing"}, {ready: false, reason: "capture running"}, {ready: true}];
  assert.equal(await waitForOperatorCA(async prompt => {prompts.push(prompt); return "";}, async () => statuses.shift()), 3);
  assert.match(prompts[1], /CA missing/);
  assert.match(prompts[2], /capture running/);
  await assert.rejects(waitForOperatorCA(async () => "n", async () => {throw Error("must not check readiness after cancel");}), /취소/);
});

test("only unexpired trusted current-user root CA records pass preflight", () => {
  const now=Date.parse("2026-12-18T00:00:00Z");
  const record={certificateDer:"fixture",status:{state:"trusted",stores:["current-user-root"],expiresAt:"2026-12-19T00:00:00Z"}};
  assert(isTrustedCARecord(record,now));
  assert(!isTrustedCARecord(null,now));
  for (const status of [{state:"failed"},{stores:[]},{expiresAt:"2026-12-17T00:00:00Z"}]) {
    assert(!isTrustedCARecord({...record,status:{...record.status,...status}},now));
  }
});

test("capture requires the tagged URL, confirmed Chrome identity, and decoded HTTPS", () => {
  const target = targetURL("https://www.naver.com/", "expected");
  const tx = {
    url: target.href, method: "GET", state: "complete", statusCode: 200,
    captureMode: "proxy_mitm", totalMs: 19,
    process: { name: "chrome.exe", attribution: "confirmed", key: { pid: 401, startTime: "test" } },
  };
  assert(isCapturedNavigation(tx, target));
  assert(isCapturedNavigation({ ...tx, url: "https://www.naver.com:443/?archscope_probe=expected" }, target));
  for (const update of [
    { url: "https://www.naver.com/" },
    { url: "https://naver.com/?archscope_probe=expected" },
    { url: "https://www.naver.com/other?archscope_probe=expected" },
    { url: "https://www.naver.com/?archscope_probe=old" },
    { method: "CONNECT" }, { state: "failed" }, { statusCode: 302 },
    { captureMode: "proxy_passthrough" }, { totalMs: undefined },
    { process: { ...tx.process, name: "msedge.exe" } },
    { process: { ...tx.process, attribution: "unknown" } },
    { process: { ...tx.process, key: { pid: 401 } } },
    { process: undefined },
  ]) assert(!isCapturedNavigation({ ...tx, ...update }, target), JSON.stringify(update));
});

test("recovery compares all four settings, including a disabled server's stored address", () => {
  const before = { flags: 9, server: "old.example.invalid:80", bypass: "<local>", pac: "" };
  const allMatch = { flags: true, server: true, bypass: true, pac: true };
  assert.deepEqual(restoredSettings(before, { ...before }), allMatch);
  for (const [field, value] of Object.entries({ flags: 1, server: "127.0.0.1:43211", bypass: "", pac: "changed" })) {
    assert.deepEqual(restoredSettings(before, { ...before, [field]: value }), { ...allMatch, [field]: false });
  }
});

test("custom test pages accept an HTTPS URL without user information or prior probes", () => {
  assert.equal(targetURL("https://en.wikipedia.org/wiki/Main_Page", "probe").href,
    "https://en.wikipedia.org/wiki/Main_Page?archscope_probe=probe");
  for (const url of ["http://example.com/", "https://user@example.com/", "https://example.com/?token=A", "https://example.com/#next"]) {
    assert.throws(() => targetURL(url));
  }
});

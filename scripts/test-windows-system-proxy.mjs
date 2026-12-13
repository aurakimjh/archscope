import assert from "node:assert/strict";
import test from "node:test";
import { isCapturedNavigation, restoredSettings, targetURL } from "./verify-windows-system-proxy.mjs";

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

// Run from the workspace root. The profile, listener and locked file belong to this test.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { waitForCapturePersistence } from '../../scripts/lib/desktop-soak-checks.mjs';

const [exeArg, runArg, originArg] = process.argv.slice(2);
assert.equal(process.platform, 'win32');
assert.equal(process.argv.length, 5);
const exe = await realpath(exeArg);
const run = path.resolve(runArg);
const origin = new URL(originArg);
assert.equal(origin.origin, `http://127.0.0.1:${origin.port}`);
assert.equal(origin.href, `${origin.origin}/`);
assert(origin.port);
await mkdir(run);
const descriptorPath = path.join(run, '.private-controller.json');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { scope: 'Native Windows production, isolated explicit proxy, bodies disabled, sustained manifest reader denies delete sharing', binarySha256: sha(await readFile(exe)), passed: false };
let child;
let lock;
let descriptor;
let command = 0;

async function control(name, params = {}) {
  const response = await fetch(descriptor.url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${descriptor.token}` },
    body: JSON.stringify({ id: `lock-${++command}`, command: name, params }), signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  assert(response.ok && result.ok, `controller ${name} failed`);
  return result.result;
}

function send(session, index) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port: Number(session.listenAddress.split(':').at(-1)),
      path: `${origin}soak?sequence=${index}`, headers: { Host: origin.host }, agent: false, timeout: 10000 }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        try {
          assert.equal(response.statusCode, 200);
          assert.equal(JSON.parse(Buffer.concat(chunks)).marker, 'desktop-soak-origin');
          resolve();
        } catch (error) { reject(error); }
      });
    });
    request.on('error', reject);
    request.on('timeout', () => request.destroy(Error('fixture response timed out')));
  });
}

async function begin() {
  const own = (await control('processes')).find(p => p.key.pid === process.pid && p.key.startTime);
  assert(own, 'missing owned producer identity');
  await control('attach', { processes: [own.key] });
  return control('start', { listenAddress: '127.0.0.1:0', captureBodies: false, retentionRows: 128, liveWindow: 128 });
}

async function pageFor(session, expected) {
  const page = await control('list', { sessionId: session.sessionId, limit: 100 });
  assert.equal(page.total, expected);
  assert.equal(page.items.length, expected);
  for (const { transaction } of page.items) {
    assert.equal(transaction.process.key.pid, process.pid);
    assert.equal(transaction.process.attribution, 'confirmed');
    assert.equal(transaction.statusCode, 200);
    assert.equal(transaction.state, 'complete');
    assert.equal(new URL(transaction.url).origin, origin.origin);
  }
  return page.items.map(i => i.transaction.id);
}

async function snapshot(store) {
  const rolling = path.join(store, 'rolling');
  const names = (await readdir(rolling)).sort();
  const manifest = await readFile(path.join(store, 'manifest.json'));
  const records = await Promise.all(names.map(name => readFile(path.join(rolling, name)).then(sha)));
  return { names, records, manifest: sha(manifest) };
}

async function lockManifest(manifest) {
  const powershell = String.raw`$ErrorActionPreference = 'Stop'
$file = [IO.File]::Open($env:ARCHSCOPE_LOCK_TEST_MANIFEST, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
try { [Console]::WriteLine('locked'); [Console]::ReadLine() | Out-Null } finally { $file.Dispose() }`;
  lock = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', powershell], {
    env: { ...process.env, ARCHSCOPE_LOCK_TEST_MANIFEST: manifest }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  lock.stderr.resume();
  const [message] = await Promise.race([
    once(lock.stdout, 'data'),
    once(lock, 'exit').then(() => { throw Error('Windows reader exited before taking lock'); }),
    delay(6000, undefined, { ref: false }).then(() => { throw Error('Windows reader did not take lock'); }),
  ]);
  assert.equal(String(message).trim(), 'locked');
}

async function unlock() {
  if (lock && lock.exitCode === null && lock.signalCode === null) {
    const exited = once(lock, 'exit');
    lock.stdin.end('\n');
    const [code] = await exited;
    assert.equal(code, 0, 'Windows reader did not release cleanly');
  }
}

async function observeFault() {
  await writeFile(path.join(run, 'ready-fault.json'), JSON.stringify({ state: 'recoverable', captured: 7, persisted: 6 }));
  for (let seconds = 0; seconds < 600; seconds++) {
    try { await readFile(path.join(run, 'native-fault-observed.flag')); return; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    await delay(1000);
  }
  throw Error('Native fault observation timed out');
}

try {
  child = spawn(exe, ['--automation-descriptor', descriptorPath], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false });
  child.stdout.resume(); child.stderr.resume();
  const ownedExit = once(child, 'exit');
  let launchError;
  child.on('error', error => { launchError = error; });
  for (let attempt = 0; attempt < 120; attempt++) {
    if (launchError) throw launchError;
    assert.equal(child.exitCode, null, 'owned desktop exited before readiness');
    try { descriptor = JSON.parse(await readFile(descriptorPath)); break; }
    catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
    await delay(250);
  }
  assert.equal(descriptor?.pid, child.pid);
  assert.equal(descriptor.schemaVersion, 1);
  assert.match(descriptor.token, /^[a-f0-9]{64}$/);
  const endpoint = new URL(descriptor.url);
  assert.equal(endpoint.href, `http://127.0.0.1:${endpoint.port}/v1/control`);
  await delay(15000);
  report.buildCommit = (await control('capabilities')).buildCommit;

  const initial = await begin();
  for (let index = 0; index < 6; index++) await send(initial, index);
  const stats = await waitForCapturePersistence(() => control('stats', { sessionId: initial.sessionId }));
  assert.equal(stats.persisted, 6);
  const priorIds = await pageFor(initial, 6);
  const store = await realpath(initial.storePath);
  const stores = await realpath(path.join(run, '.archscope-captures'));
  assert.equal(path.dirname(store), stores);
  const manifest = await realpath(path.join(store, 'manifest.json'));
  assert.equal(path.dirname(manifest), store);
  const before = await snapshot(store);
  assert.equal(before.names.length, 6);
  await writeFile(path.join(run, '.private-session.json'), JSON.stringify(initial));

  await lockManifest(manifest);
  assert.equal(lock.exitCode, null);
  await send(initial, 6);
  let state;
  for (let attempt = 0; attempt < 60; attempt++) {
    state = await control('status');
    if (state.state === 'recoverable') break;
    await delay(250);
  }
  assert.equal(state.state, 'recoverable', 'write error must stop capture and report incomplete persistence');
  assert.equal(lock.exitCode, null, 'reader must still hold the manifest through stop');
  assert.deepEqual(await snapshot(store), before, 'failed write/stop must preserve manifest and all committed rows');
  assert((await readdir(store)).every(name => !name.startsWith('pending-')), 'failed manifest writes left staging files');
  const failed = await control('stats', { sessionId: initial.sessionId });
  assert.deepEqual([failed.captured, failed.persisted, failed.dropped], [7, 6, 0]);
  const events = await control('events', { after: 0, limit: 100 });
  assert(events.items.some(event => event.kind === 'error' && /manifest\.json/i.test(JSON.stringify(event.data))), 'user-facing manifest error event missing');
  report.fault = { state: state.state, captured: 7, persisted: 6, dropped: 0, errorEvent: true, committedManifestAndRowsUnchanged: true, stagingFilesRemoved: true };
  await unlock();
  await observeFault();

  assert.deepEqual(await pageFor(initial, 6), priorIds);
  const exportedPath = path.join(run, 'before-lock.httpsession');
  await control('save', { source: { sessionId: initial.sessionId }, destination: exportedPath, format: 'session', scope: 'all', ids: [], selectedId: priorIds[0] });
  const savedBytes = await readFile(exportedPath);
  assert.deepEqual(JSON.parse(savedBytes).transactions.map(row => row.id), priorIds);
  report.preFaultExportSha256 = sha(savedBytes);
  assert.equal((await control('open', { path: exportedPath })).selectedId, priorIds[0]);

  const retry = await begin();
  assert.notEqual(retry.sessionId, initial.sessionId);
  for (let index = 7; index < 11; index++) await send(retry, index);
  const after = await waitForCapturePersistence(() => control('stats', { sessionId: retry.sessionId }));
  assert.deepEqual([after.captured, after.persisted, after.dropped], [4, 4, 0]);
  await pageFor(retry, 4);
  assert.equal((await control('stop', { sessionId: retry.sessionId })).state, 'finalized');
  assert.deepEqual(await pageFor(initial, 6), priorIds);
  assert.deepEqual((await snapshot(store)).records, before.records);
  report.retry = { finalized: true, rows: 4, oldRowsStillReadable: 6, oldSelectionReopened: true };
  report.passed = true;
  await writeFile(path.join(run, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Owned manifest lock reproduces bounded write failure; capture recovery and retry passed');
  await ownedExit;
} catch (error) {
  await writeFile(path.join(run, '.private-failure.txt'), String(error.stack ?? error));
  await writeFile(path.join(run, 'result.json'), JSON.stringify({ ...report, passed: false }, null, 2) + '\n');
  console.error('Manifest lock verification failed; see scoped private diagnostics');
  process.exitCode = 1;
} finally {
  await unlock();
}

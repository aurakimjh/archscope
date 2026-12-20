import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [arch, exeArg, fixtureArg, outArg, expectedCommit] = process.argv.slice(2);
assert(['amd64', '386'].includes(arch) && /^[a-f0-9]{40}$/.test(expectedCommit));
const output = path.resolve(outArg);
const executable = path.resolve(exeArg);
const fixture = path.resolve(fixtureArg);
await mkdir(output);
const read = async name => JSON.parse(await readFile(name, 'utf8'));
const sha = async name => createHash('sha256').update(await readFile(name)).digest('hex');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const sourceHash = await sha(fixture);
const session = await read(fixture);
assert.equal(session.transactions.length, 12);
const partial = session.transactions[1];
Object.assign(partial, { state: 'receiving', comment: '부분 응답' });
const failed = session.transactions[2];
Object.assign(failed, { state: 'failed', error: 'synthetic connection closed', starred: true, comment: '실패 응답' });
const source = path.join(output, 'mixed.httpsession');
await writeFile(source, JSON.stringify(session), { flag: 'wx' });
const bad = path.join(output, 'truncated.httpsession');
await writeFile(bad, '{"type":"archscope-http-session","schemaVersion":1,', { flag: 'wx' });

const report = { schemaVersion: 1, arch, buildCommit: expectedCommit, executableSha256: await sha(executable),
  originalFixtureSha256: sourceHash, mixedFixtureSha256: await sha(source), cases: [], passed: false };
const descriptorFile = path.join(output, '.private-controller.json');
const app = spawn(executable, ['--automation-descriptor', descriptorFile], { stdio: 'ignore', windowsHide: false });
const ended = new Promise(resolve => app.once('exit', (code, signal) => resolve({ code, signal })));
let controlCount = 0;
let descriptor;
let keepWindow = false;
try {
  for (let retry = 0; retry < 150; retry++) {
    assert.equal(app.exitCode, null);
    try { descriptor = await read(descriptorFile); if (descriptor.pid === app.pid) break; } catch { /* Wait for startup. */ }
    await wait(100);
  }
  assert.equal(descriptor?.pid, app.pid);
  const address = new URL(descriptor.url);
  assert(address.protocol === 'http:' && address.hostname === '127.0.0.1' && address.pathname === '/v1/control');
  const call = async (command, params = {}, expectOK = true) => {
    const response = await fetch(address, { method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${descriptor.token}` },
      body: JSON.stringify({ id: `session-matrix-${++controlCount}`, command, params }) });
    const reply = await response.json();
    assert.equal(Boolean(reply.ok), expectOK, `Unexpected ${command} result: ${reply.error ?? response.status}`);
    return expectOK ? reply.result : reply.error;
  };
  assert.equal((await call('capabilities')).buildCommit, expectedCommit);
  const owner = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/acceptance/layout/sample-owned-process-tree.ps1',
    '-RootProcessId', String(app.pid), '-ExpectedExecutable', executable], { encoding: 'utf8', windowsHide: true }));
  await writeFile(path.join(output, '.private-owner.json'), JSON.stringify({ pid: app.pid, start: owner.rootStartTime, executable }));
  await wait(6000);
  assert.deepEqual(await call('open', { path: source }), { transactions: 12, selectedId: session.selectedId });

  const expected = [session.transactions[8], failed, partial];
  const ids = [expected[0].id, failed.id, expected[0].id, partial.id];
  const base = { source: { path: source }, scope: 'filtered', ids, selectedId: failed.id };
  for (const [format, extension] of [['session', 'httpsession'], ['har', 'har']]) {
    const destination = path.join(output, `filtered.${extension}`);
    assert.equal(await call('save', { ...base, destination, format }), expected.length);
    const saved = await read(destination);
    const doc = format === 'har' ? saved.log._archscope : saved;
    assert.equal(doc.scope, 'filtered');
    assert.equal(doc.selectedId, failed.id);
    assert.deepEqual(doc.transactions.map(tx => tx.id), expected.map(tx => tx.id));
    for (let idx = 0; idx < expected.length; idx++) {
      const row = doc.transactions[idx], original = expected[idx];
      for (const field of ['id', 'url', 'method', 'state'])
        assert.equal(row[field], original[field], `${format}: filtered row ${idx}, ${field}`);
      for (const [field, defaultValue] of [['starred', false], ['comment', ''], ['error', '']]) {
        const exported = Object.hasOwn(row, field) ? row[field] : defaultValue;
        const input = Object.hasOwn(original, field) ? original[field] : defaultValue;
        assert.equal(exported, input, `${format}: filtered row ${idx}, ${field}`);
      }
      for (const side of ['request', 'response'])
        assert.equal(row[side].bodyPreview, original[side].bodyPreview, `${format}: filtered row ${idx}, ${side}`);
    }
    assert.deepEqual(await call('open', { path: destination }), { transactions: 3, selectedId: failed.id });
    report.cases.push({ name: `filtered-${format}`, count: 3, orderedDeduplicatedIDs: true, selectedIDRetained: true,
      mixedStates: expected.map(tx => tx.state), allBodiesAndAnnotationsMatch: true, sha256: await sha(destination) });
  }
  const empty = path.join(output, 'empty.httpsession');
  assert.equal(await call('save', { ...base, destination: empty, format: 'session', ids: [] }), 0);
  assert.deepEqual(await call('open', { path: empty }), { transactions: 0, selectedId: '' });
  const stale = path.join(output, 'stale.httpsession');
  assert.match(await call('save', { ...base, destination: stale, format: 'session', ids: ['synthetic-missing'] }, false), /filtered exchange no longer available/);
  await assert.rejects(access(stale), { code: 'ENOENT' });
  assert.match(await call('open', { path: bad }, false), /unexpected end of JSON input/);
  report.cases.push({ name: 'empty-filter', reopensWithNoSelection: true },
    { name: 'stale-id', rejectedWithoutCreatingTarget: true }, { name: 'truncated-json', rejectedByOpen: true });
  const selected = path.join(output, 'filtered.httpsession');
  assert.deepEqual(await call('open', { path: selected }), { transactions: 3, selectedId: failed.id });
  assert.equal(await sha(fixture), sourceHash);
  assert.equal(await sha(source), report.mixedFixtureSha256);
  report.sourceFilesUnchanged = true;
  report.passed = true;
  keepWindow = true;
} finally {
  await writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
  if (keepWindow) {
    console.log(JSON.stringify({ arch, passed: true, cases: report.cases.length, readyForUI: true }));
    while (app.exitCode === null && app.signalCode === null) {
      try { await access(path.join(output, '.stop')); break; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      await wait(250);
    }
  }
  if (app.exitCode === null && app.signalCode === null) app.kill();
  await writeFile(path.join(output, 'lifecycle.json'), JSON.stringify(await ended));
}

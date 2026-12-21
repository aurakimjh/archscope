import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [arch, appPath, outPath, commit, expectedHash] = process.argv.slice(2);
assert(process.platform === 'win32' && ['amd64', '386'].includes(arch));
assert.match(commit, /^[a-f0-9]{40}$/);
const appFile = path.resolve(appPath);
const output = path.resolve(outPath);
await mkdir(output);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
assert.equal(await sha(appFile), expectedHash);
const report = { schemaVersion: 1, arch, source: commit, executableSha256: expectedHash, passed: false };
const descriptorPath = path.join(output, 'controller.private.json');
const origin = http.createServer((request, response) => {
  if (request.url === '/after-resume') {
    response.setHeader('Set-Cookie', ['fixture=one; Path=/a; HttpOnly; SameSite=Lax', 'fixture=two; Path=/b; Max-Age=60']);
  }
  response.writeHead(200, { 'Content-Type': 'text/plain' });
  response.end('owned parity probe');
});
origin.listen(0, '127.0.0.1');
await once(origin, 'listening');
const app = spawn(appFile, ['--automation-descriptor', descriptorPath], { cwd: output, stdio: 'ignore' });
const appExited = once(app, 'exit');
let lock;
let lockExited;

async function until(check, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(100);
  }
  throw Error('The owned verification operation did not finish in time');
}

try {
  const descriptor = await until(async () => {
    assert.equal(app.exitCode, null);
    try {
      const current = await read(descriptorPath);
      return current.pid === app.pid && current;
    } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
  });
  const target = new URL(descriptor.url);
  assert.equal(target.href, 'http://127.0.0.1:' + target.port + '/v1/control');
  assert.match(descriptor.token, /^[a-f0-9]{64}$/);
  const headers = { 'Content-Type': 'application/json', Connection: 'close', Authorization: 'Bearer ' + descriptor.token };
  let next = 0;
  const execute = async (command, params = {}, id = 'parity-' + (++next)) => {
    const response = await fetch(target, { method: 'POST', headers, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ id, command, params }) });
    assert.equal(response.status, 200);
    const reply = await response.json();
    assert.equal(reply.id, id);
    return reply;
  };
  const call = async (command, params, id) => {
    const reply = await execute(command, params, id);
    assert(reply.ok, command + ': ' + reply.error);
    return reply.result;
  };
  const reject = async (command, params, reason, id) => {
    const reply = await execute(command, params, id);
    assert(!reply.ok, command + ' unexpectedly succeeded');
    assert.match(reply.error, reason, command);
  };
  assert.equal((await call('capabilities')).buildCommit, commit);
  assert.equal(await call('visible', { value: true }), true);
  const config = { backend: 'explicit_proxy', listenAddress: '127.0.0.1:0', captureBodies: false, retentionRows: 128, liveWindow: 128 };
  await reject('start', config, /attach process instances/);
  const producer = (await call('processes')).find(row => row.key.pid === process.pid && row.key.startTime);
  assert(producer);
  await reject('attach', { processes: [{ ...producer.key, startTime: '1970-01-01T00:00:00Z' }] }, /identity changed/);
  await call('attach', { processes: [producer.key] });
  const [session, replay] = await Promise.all([call('start', config, 'same-start'), call('start', config, 'same-start')]);
  assert.deepEqual(session, replay);
  assert.equal(session.state, 'running');
  assert.match(session.listenAddress, /^127\.0\.0\.1:\d+$/);
  await reject('start', { ...config, retentionRows: 127 }, /request ID reused/, 'same-start');
  await reject('start', config, /already active/);
  await reject('detach', {}, /stop capture before detaching/);
  await reject('clear', { sessionId: 'missing-fixture-session' }, /session not found/);
  const request = { sessionId: session.sessionId };
  const send = caseName => new Promise((resolve, rejectRequest) => {
    const url = 'http://127.0.0.1:' + origin.address().port + '/' + caseName;
    const req = http.get({ host: '127.0.0.1', port: Number(session.listenAddress.split(':').at(-1)), path: url,
      agent: false, timeout: 5000, headers: { Host: new URL(url).host } }, response => {
      response.setEncoding('utf8');
      let text = '';
      response.on('data', part => { text += part; });
      response.on('error', rejectRequest);
      response.on('end', () => {
        try { assert.equal(response.statusCode, 200); assert.equal(text, 'owned parity probe'); resolve(); }
        catch (error) { rejectRequest(error); }
      });
    });
    req.on('timeout', () => req.destroy(Error('owned synthetic request timed out')));
    req.on('error', rejectRequest);
  });
  const settled = count => until(async () => {
    const stats = await call('stats', request);
    assert.equal(stats.dropped, 0);
    assert(stats.captured <= count && stats.persisted <= count);
    return stats.captured === count && stats.persisted === count;
  });
  await send('before-pause');
  await settled(1);
  assert.equal((await call('pause', request)).paused, true);
  await send('while-paused');
  await delay(350);
  await settled(1);
  assert.equal((await call('resume', request)).paused, false);
  await send('after-resume');
  await settled(2);
  assert.equal((await call('stop', request)).state, 'finalized');
  const rows = (await call('list', { ...request, limit: 10 })).items.map(item => item.transaction);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => new URL(row.url).pathname), ['/before-pause', '/after-resume']);
  assert(rows.every(row => row.process.attribution === 'confirmed' && row.process.key.startTime === producer.key.startTime &&
    row.process.key.pid === producer.key.pid));
  const firstPage = await call('events', { after: 0, limit: 2 });
  assert.equal(firstPage.items.length, 2);
  assert(!firstPage.resyncRequired);
  let cursor = firstPage.items.at(-1).sequence;
  const observedEvents = [...firstPage.items];
  while (cursor < firstPage.latest) {
    const page = await call('events', { after: cursor, limit: 2 });
    assert(!page.resyncRequired && page.items.length > 0);
    for (const item of page.items) assert.equal(item.sequence, ++cursor);
    observedEvents.push(...page.items);
  }
  assert(observedEvents[0].kind === 'started' && observedEvents.at(-1).kind === 'stopped');
  assert(observedEvents.every(item => item.sessionId === session.sessionId));
  assert.equal((await call('events', { after: cursor + 1, limit: 2 })).resyncRequired, true);

  const canceledID = 'incomplete-client-cancel';
  const payload = JSON.stringify({ id: canceledID, command: 'start', params: config });
  const incomplete = http.request(target, { method: 'POST', headers: { ...headers, 'Content-Length': Buffer.byteLength(payload) } });
  const closed = new Promise(resolve => { incomplete.on('error', () => {}); incomplete.on('close', resolve); });
  incomplete.write(payload.slice(0, payload.indexOf('"params"')));
  await delay(125);
  incomplete.destroy();
  await closed;
  assert.equal((await call('status')).sessionId, session.sessionId);
  const nextSession = await call('start', config, canceledID);
  assert.notEqual(nextSession.sessionId, session.sessionId);
  assert.equal((await call('stop', { sessionId: nextSession.sessionId })).state, 'finalized');
  assert.equal(await call('detach'), true);
  report.control = { visible: true, staleProcessIdentityRejected: true, concurrentStartExecutedOnce: true,
    conflictingReplayRejected: true, activeStartAndDetachRejected: true, staleClearRejected: true,
    canceledIncompleteRequestHadNoEffectAndIDReusable: true, eventPageSize: 2, orderedEvents: observedEvents.length,
    invalidCursorRequestedResync: true, captured: 2, pausedRequestForwarded: true, persisted: 2, dropped: 0 };

  const ids = [rows[1].id, rows[0].id];
  const selectedId = rows[1].id;
  const exportBase = { source: request, scope: 'filtered', ids, selectedId };
  const portable = path.join(output, 'stable.httpsession');
  assert.equal(await call('save', { ...exportBase, destination: portable, format: 'session' }), 2);
  const before = await sha(portable);
  const readyFile = path.join(output, 'lock-ready.flag');
  const encoded = Buffer.from(
    "$ErrorActionPreference='Stop'; $item=[IO.File]::Open($env:ARCHSCOPE_PARITY_LOCK,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read); try{[IO.File]::WriteAllText($env:ARCHSCOPE_PARITY_READY,'locked');[void][Console]::ReadLine()}finally{$item.Dispose()}",
    'utf16le').toString('base64');
  lock = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    cwd: output, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'],
    env: { ...process.env, ARCHSCOPE_PARITY_LOCK: portable, ARCHSCOPE_PARITY_READY: readyFile },
  });
  lockExited = once(lock, 'exit');
  await until(async () => {
    assert.equal(lock.exitCode, null);
    try { await access(readyFile); return true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  });
  const annotations = { [selectedId]: { starred: true, comment: '복구 Ω & <체크>' } };
  const annotated = { ...exportBase, annotations };
  await reject('save', { ...annotated, destination: portable, format: 'session' }, /rename|denied|sharing|in use/i);
  assert.equal(await sha(portable), before);
  assert(!(await readdir(output)).some(name => name.startsWith('.archscope-export-')));
  lock.stdin.end('\n');
  assert.equal((await lockExited)[0], 0);
  assert.equal(await call('save', { ...annotated, destination: portable, format: 'session' }), 2);
  assert.notEqual(await sha(portable), before);
  const fixture = await read(portable);
  assert.deepEqual(fixture.transactions.map(row => row.id), ids);
  assert.equal(fixture.transactions[0].comment, annotations[selectedId].comment);
  const xml = path.join(output, 'filtered.xml');
  assert.equal(await call('save', { ...annotated, destination: xml, format: 'xml' }), 2);
  assert.deepEqual(await call('open', { path: xml }), { transactions: 2, selectedId });
  const restored = path.join(output, 'restored.httpsession');
  assert.equal(await call('save', { source: { path: xml }, destination: restored, format: 'session', scope: 'all', selectedId }), 2);
  const restoredDoc = await read(restored);
  const normalizeAbsentCookies = doc => doc.transactions.map(row => ({ ...row,
    request: { ...row.request, cookies: row.request.cookies ?? [] },
    response: { ...row.response, cookies: row.response.cookies ?? [] } }));
  assert.deepEqual(normalizeAbsentCookies(restoredDoc), normalizeAbsentCookies(fixture));
  const cookies = restoredDoc.transactions[0].response.cookies;
  assert.deepEqual(cookies.map(cookie => cookie.name), ['fixture', 'fixture']);
  assert.deepEqual(cookies.map(cookie => cookie.attributes.find(attribute => attribute.name.toLowerCase() === 'path').value), ['/a', '/b']);
  const publicFixture = path.resolve('apps/engine-native/internal/capture/halog/testdata/reference-v764.halog');
  const fixtureDigest = await sha(publicFixture);
  const legacyRows = await call('legacy-log', { path: publicFixture });
  assert.equal(legacyRows.length, 1);
  assert(legacyRows[0].request.bodyPreview && legacyRows[0].response.bodyPreview);
  for (const format of ['xml', 'xml_compact']) {
    const file = path.join(output, 'offline-' + format + '.xml');
    const id = legacyRows[0].id;
    assert.equal(await call('save', { source: { path: publicFixture }, scope: 'all', format, destination: file, selectedId: id }), 1);
    const [row] = await call('legacy-log', { path: file });
    assert.deepEqual(await call('open', { path: file }), { transactions: 1, selectedId: id });
    assert.equal(row.id, id);
    for (const side of ['request', 'response']) {
      if (format === 'xml') assert.equal(row[side].bodyPreview, legacyRows[0][side].bodyPreview);
      else {
        assert.equal(row[side].bodyPreview ?? '', '');
        assert.equal(row[side].bodyStorage, 'export_omitted');
      }
      assert.deepEqual(row[side].headers, legacyRows[0][side].headers);
    }
  }
  assert.equal(await sha(publicFixture), fixtureDigest);
  const disclosure = '\nArchScope semantic export; reconstructed streams, unverified OS attribution.';
  const commentCases = ['owned synthetic annotation', 'a'.repeat(4050), 'b'.repeat(4096)];
  for (const [index, comment] of commentCases.entries()) {
    const input = path.join(output, 'comment-' + index + '.httpsession');
    const original = path.join(output, 'comment-' + index + '.halog');
    const repeated = path.join(output, 'comment-reexport-' + index + '.halog');
    const row = { ...legacyRows[0], comment };
    await writeFile(input, JSON.stringify({
      type: 'archscope-http-session', schemaVersion: 1, scope: 'all', transactions: [row],
    }));
    for (const [source, destination] of [[input, original], [original, repeated]]) {
      assert.equal(await call('save', { source: { path: source }, scope: 'all', format: 'native', destination }), 1);
      const [reopened] = await call('legacy-log', { path: destination });
      assert.equal(reopened.comment, index === 0 ? comment + disclosure : comment);
    }
  }
  await reject('save', { ...annotated, destination: path.join(output, 'invalid.halog'), format: 'xml' }, /HALOG_FORMAT_MISMATCH/);
  await assert.rejects(access(path.join(output, 'invalid.halog')), { code: 'ENOENT' });
  report.session = { lockedOverwriteRejected: true, priorFileBytePreserved: true, noStagingFilesAfterFailure: true,
    retrySavedRows: 2, xmlRoundTripFieldEquality: true, orderedIDs: true, selectedIDRetained: true, unicodeAnnotationRetained: true,
    duplicateCookiePathsRetained: true, offlineFullAndCompactXML: true, offlineFixtureSha256: fixtureDigest,
    halogRepeatedCommentExports: commentCases.map(comment => Buffer.byteLength(comment, 'utf8')),
    wrongExtensionRejectedWithoutOutput: true, xmlSha256: await sha(xml) };
  report.passed = true;
} finally {
  if (lock && lock.exitCode === null) lock.stdin.end('\n');
  if (lockExited) await lockExited;
  if (app.exitCode === null) app.kill();
  await appExited.catch(() => {});
  origin.closeAllConnections();
  origin.close();
  await writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify(report));

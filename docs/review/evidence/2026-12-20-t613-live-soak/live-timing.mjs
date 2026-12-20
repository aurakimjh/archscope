import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cases, issue } from './timing-cases.mjs';

const [exeArg, outputArg, originArg] = process.argv.slice(2);
const origin = new URL(originArg);
assert(origin.protocol === 'http:' && origin.hostname === '127.0.0.1' && !origin.username && !origin.password && origin.pathname === '/' && !origin.search && !origin.hash);
const executable = path.resolve(exeArg), output = path.resolve(outputArg);
await mkdir(output);
const descriptorPath = path.join(output, '.private-controller.json');
const app = spawn(executable, ['--automation-descriptor', descriptorPath], { stdio: 'ignore', windowsHide: false });
const exited = new Promise(resolve => app.once('exit', (code, signal) => resolve({ code, signal })));
const producer = fork(fileURLToPath(new URL('./timing-cases.mjs', import.meta.url)));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let descriptor, session, controlId = 0;
const find = async (name, predicate) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    const item = await predicate();
    if (item) return item;
    await delay(100);
  }
  throw Error(`Timed out waiting for ${name}`);
};
async function call(command, params = {}) {
  const response = await fetch(descriptor.url, { method:'POST', signal:AbortSignal.timeout(30000),
    headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${descriptor.token}` },
    body:JSON.stringify({ id:`live-timing-${++controlId}`, command, params }) });
  const reply = await response.json();
  assert(response.ok && reply.ok, reply.error ?? String(response.status));
  return reply.result;
}
try {
  descriptor = await find('owned desktop', async () => {
    assert.equal(app.exitCode, null);
    try { const result = JSON.parse(await readFile(descriptorPath, 'utf8')); return result.pid === app.pid && result; }
    catch { return null; }
  });
  const control = new URL(descriptor.url);
  assert(control.protocol === 'http:' && control.hostname === '127.0.0.1' && control.pathname === '/v1/control' && /^[a-f0-9]{64}$/.test(descriptor.token));
  const { buildCommit } = await call('capabilities');
  const keys = await find('fixture producer identities', async () => {
    const processes = await call('processes');
    const selected = [process.pid, producer.pid].map(pid => processes.find(row => row.key.pid === pid && row.key.startTime)?.key);
    return selected.every(Boolean) && selected;
  });
  await delay(5000);
  await call('attach', { processes: keys });
  session = await call('start', { listenAddress:'127.0.0.1:0', captureBodies:false, retentionRows:128, liveWindow:128 });
  assert.match(session.listenAddress, /^127\.0\.0\.1:\d+$/);
  const proxyPort = Number(session.listenAddress.split(':')[1]);
  const clientStatuses = [];
  for (const fixture of cases) {
    const status = fixture.producer === 'A' ? await issue(origin, proxyPort, fixture) : await new Promise((resolve, reject) => {
      producer.once('message', reply => reply.error ? reject(Error(reply.error)) : resolve(reply.status));
      producer.send({ origin:origin.href, proxyPort, name:fixture.name });
    });
    assert.equal(status, fixture.status || 502, fixture.name);
    clientStatuses.push(status);
  }
  const stats = await find('six persisted transactions', async () => {
    const state = await call('stats', { sessionId:session.sessionId });
    assert.equal(state.dropped, 0);
    assert(state.captured <= cases.length);
    return state.persisted === cases.length && state.captured === cases.length && state;
  });
  const keysByProducer = new Map([['A', keys[0]],['B',keys[1]]]);
  const page = await call('list', { sessionId:session.sessionId, limit:20 });
  assert.equal(page.total, cases.length);
  const matching = new Map(page.items.map(item => [new URL(item.transaction.url).pathname, item.transaction.id]));
  const rows = [];
  for (const fixture of cases) {
    const id = matching.get(`/timing/${fixture.name}`);
    assert(id, fixture.name);
    const tx = await call('detail', { sessionId:session.sessionId, id });
    assert.equal(new URL(tx.url).origin, origin.origin);
    assert.equal(tx.method, fixture.method);
    assert.equal(tx.statusCode ?? 0, fixture.status);
    assert.equal(tx.state, fixture.status ? 'complete' : 'failed');
    assert.deepEqual(tx.process?.key, keysByProducer.get(fixture.producer));
    assert.equal(tx.process?.attribution, 'confirmed');
    assert(tx.totalMs >= fixture.delayMs, fixture.name);
    assert(!tx.request.bodyPreview && !tx.response.bodyPreview, 'body capture must remain disabled');
    if (fixture.status) {
      assert.equal(tx.response.contentType, fixture.mime);
      assert.equal(tx.timings?.proxyUpstream?.wait.state, 'known');
      assert(tx.timings.proxyUpstream.wait.ms >= fixture.delayMs, fixture.name);
    }
    rows.push({ name:fixture.name, producer:fixture.producer, method:tx.method, status:tx.statusCode || 0,
      state:tx.state, durationMs:tx.totalMs, startMs:Date.parse(tx.startedAt), endMs:Date.parse(tx.endedAt),
      mime:tx.response.contentType ?? '', timings:tx.timings ?? {} });
  }
  const { sessionId: _private, ...counters } = stats;
  const report = { buildCommit, binarySha256:createHash('sha256').update(await readFile(executable)).digest('hex'),
    captureBodies:false, selectedProducerIdentities:keys.length, nativeUIState:'running', clientStatuses, counters, rows };
  await writeFile(path.join(output,'ready.json'), JSON.stringify(report,null,2));
  console.log(JSON.stringify({ running:stats.state, rows:rows.length, status:rows.map(row => row.status) }));
  await find('native observations', async () => { try { await access(path.join(output,'.native-done')); return true; } catch { await delay(5000); return false; } });
  assert.equal((await call('stop', {sessionId:session.sessionId})).state,'finalized');
  await writeFile(path.join(output,'result.json'),JSON.stringify({...report, finalized:true},null,2));
} finally {
  producer.kill();
  if (session && app.exitCode === null) { try { await call('stop', { sessionId:session.sessionId }); } catch {} }
  if (app.exitCode === null && app.signalCode === null) app.kill();
  await writeFile(path.join(output,'lifecycle.json'),JSON.stringify(await exited));
}

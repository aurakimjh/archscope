import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [arch, exeArgument, outArgument, source, expectedHash] = process.argv.slice(2);
assert(process.platform === 'win32' && ['amd64', '386'].includes(arch));
assert.match(source, /^[a-f0-9]{40}$/);
const executable = path.resolve(exeArgument);
const output = path.resolve(outArgument);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
assert.equal(await sha(executable), expectedHash);
await mkdir(output);
const report = { schemaVersion: 1, arch, source, executableSha256: expectedHash, passed: false, captureBodies: false };
const upload = ['첫 청크', '\u0000중간', 'Ω 끝'];
const download = ['첫 응답', ' 마지막'];
const hint = index => '</owned-' + index + '.css>; rel=preload';
let acknowledge = () => {};
const firstChunkObserved = new Promise(resolve => { acknowledge = resolve; });
let receivedUpload = false, streamedBeforeOriginFinished = false, streamAllowed = false;
const origin = http.createServer((incoming, reply) => {
  if (incoming.url === '/redirect' && incoming.method === 'GET') {
    reply.writeProcessing();
    reply.writeEarlyHints({ link: hint('redirect') });
    reply.writeHead(302, { Location: '/stream' });
    reply.end('follow redirect');
    return;
  }
  if (incoming.url !== '/stream' || incoming.method !== 'POST') { reply.writeHead(404).end(); return; }
  const chunks = [];
  incoming.on('data', chunk => chunks.push(chunk));
  incoming.on('end', async () => {
    receivedUpload = Buffer.concat(chunks).toString('utf8') === upload.join('') &&
      incoming.trailers['x-upload-final'] === 'complete';
    if (!receivedUpload) { reply.writeHead(400).end(); return; }
    for (let index = 0; index < 18; index++) reply.writeEarlyHints({ link: hint(index) });
    reply.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Trailer: 'X-Download-Final' });
    reply.write(download[0]);
    await Promise.race([firstChunkObserved, delay(5000)]);
    streamedBeforeOriginFinished = streamAllowed;
    reply.addTrailers({ 'X-Download-Final': 'complete' });
    reply.end(download[1]);
  });
});
origin.listen(0, '127.0.0.1');
await once(origin, 'listening');
const peer = 'http://127.0.0.1:' + origin.address().port;
const descriptorPath = path.join(output, 'controller.private.json');
const app = spawn(executable, ['--automation-descriptor', descriptorPath], { cwd: output, stdio: 'ignore' });
const exited = once(app, 'exit');

async function until(readReady) {
  const limit = Date.now() + 20000;
  while (Date.now() < limit) {
    const current = await readReady();
    if (current) return current;
    await delay(100);
  }
  throw Error('The owned desktop did not complete the operation');
}

try {
  const descriptor = await until(async () => {
    assert.equal(app.exitCode, null);
    try { const value = await read(descriptorPath); return value.pid === app.pid && value; }
    catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
  });
  const controller = new URL(descriptor.url);
  assert.equal(controller.href, 'http://127.0.0.1:' + controller.port + '/v1/control');
  assert.match(descriptor.token, /^[a-f0-9]{64}$/);
  let counter = 0;
  async function call(command, params = {}) {
    const response = await fetch(controller, { method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + descriptor.token, 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify({ id: 'exchange-' + (++counter), command, params }) });
    assert.equal(response.status, 200);
    const message = await response.json();
    assert(message.ok, command + ': ' + message.error);
    return message.result;
  }
  assert.equal((await call('capabilities')).buildCommit, source);
  const own = (await call('processes')).find(item => item.key.pid === process.pid && item.key.startTime);
  assert(own);
  await call('attach', { processes: [own.key] });
  const session = await call('start', { backend: 'explicit_proxy', captureBodies: false, listenAddress: '127.0.0.1:0' });
  assert.match(session.listenAddress, /^127\.0\.0\.1:\d+$/);
  const originHost = new URL(peer).host;
  async function send(location, method, pieces = []) {
    return new Promise((resolve, reject) => {
      const headers = { Host: originHost };
      if (pieces.length) {
        headers.Trailer = 'X-Upload-Final';
        headers['Transfer-Encoding'] = 'chunked';
      }
      const information = [];
      const outbound = http.request({ host: '127.0.0.1', port: Number(session.listenAddress.split(':').at(-1)),
        path: new URL(location, peer).href, method, headers, agent: false, timeout: 10000 }, response => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', chunk => {
          text += chunk;
          if (pieces.length && text.startsWith(download[0])) { streamAllowed = true; acknowledge(); }
        });
        response.on('error', reject);
        response.on('end', () => resolve({ code: response.statusCode, location: response.headers.location, information, text, trailers: response.trailers }));
      });
      outbound.on('information', details => information.push({ status: details.statusCode, link: details.headers.link }));
      outbound.on('error', reject);
      outbound.on('timeout', () => outbound.destroy(Error('fixture request timed out')));
      for (const part of pieces) outbound.write(part);
      if (pieces.length) outbound.addTrailers({ 'X-Upload-Final': 'complete' });
      outbound.end();
    });
  }
  const redirect = await send('/redirect', 'GET');
  assert.equal(redirect.code, 302);
  assert.equal(redirect.location, '/stream');
  assert.deepEqual(redirect.information.map(item => item.status), [102, 103]);
  assert.equal(redirect.information[1].link, hint('redirect'));
  const final = await send(redirect.location, 'POST', upload);
  assert.equal(final.code, 200);
  assert.equal(final.text, download.join(''));
  assert(receivedUpload && streamedBeforeOriginFinished);
  assert.equal(final.trailers['x-download-final'], 'complete');
  assert.deepEqual(final.information, Array.from({ length: 18 }, (_, index) => ({ status: 103, link: hint(index) })));

  const options = { sessionId: session.sessionId };
  const stats = await until(async () => {
    const current = await call('stats', options);
    assert(current.captured <= 2 && current.dropped === 0);
    return current.captured === 2 && current.persisted === 2 && current;
  });
  assert.equal((await call('stop', options)).state, 'finalized');
  const list = await call('list', { ...options, limit: 10 });
  assert.equal(list.total, 2);
  const [first, last] = await Promise.all(list.items.map(item =>
    call('detail', { ...options, id: item.transaction.id })));
  assert.deepEqual([first.method, first.statusCode, first.redirectUrl, last.method, last.statusCode], ['GET', 302, '/stream', 'POST', 200]);
  assert.deepEqual(first.informational.map(item => item.status), [102, 103]);
  assert.equal(first.informationalTruncated ?? false, false);
  assert.equal(last.informationalTruncated, true);
  assert.deepEqual(last.informational.map(item => ({
    status: item.status, link: item.headers.find(header => header.name.toLowerCase() === 'link').value,
  })), Array.from({ length: 16 }, (_, index) => ({ status: 103, link: hint(index) })));
  for (const row of [first, last]) {
    assert.equal(row.process.attribution, 'confirmed');
    assert.deepEqual(row.process.key, own.key);
    assert.equal(row.state, 'complete');
    assert.equal(row.request.bodyPreview ?? '', '');
    assert.equal(row.response.bodyPreview ?? '', '');
    let previous = Date.parse(row.startedAt);
    for (const event of row.informational) {
      const received = Date.parse(event.receivedAt);
      assert(received >= previous && received <= Date.parse(row.endedAt));
      previous = received;
    }
  }
  const destination = path.join(output, 'exchanges.httpsession');
  assert.equal(await call('save', { destination, source: options, format: 'session', scope: 'all', selectedId: last.id }), 2);
  assert.deepEqual(await call('open', { path: destination }), { transactions: 2, selectedId: last.id });
  const saved = await read(destination);
  assert.deepEqual(saved.transactions.map(row => row.informational), [first.informational, last.informational]);
  assert.deepEqual(saved.transactions.map(row => row.id), [first.id, last.id]);
  Object.assign(report, {
    passed: true, captured: stats.captured, persisted: stats.persisted, dropped: stats.dropped,
    orderedStatuses: [302, 200], redirectInterim: [102, 103], finalInterimForwarded: 18, finalInterimRetained: 16,
    interimCapReported: true, exactSelectedProcess: true, uploadChunksAndTrailerPreserved: true,
    responseStreamedBeforeOriginCompleted: true, downloadChunksAndTrailerPreserved: true,
    savedAndReopenedWithSelection: true, exportSha256: await sha(destination),
  });
} finally {
  if (app.exitCode === null) app.kill();
  await exited.catch(() => {});
  origin.closeAllConnections();
  origin.close();
  await writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify(report));

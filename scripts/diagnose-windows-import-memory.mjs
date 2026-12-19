// Owned Windows WebView2 numeric diagnosis. This instrumented run never
// substitutes for ordinary production memory acceptance or allocator tracing.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { importMemoryDocuments } from './lib/import-memory-fixtures.mjs';
import { connectMemoryProbe, readRendererMemory, verifyOwnedDebugSample } from './lib/renderer-memory-probe.mjs';
import { connectAllocatorMemoryProbe } from './lib/renderer-allocator-probe.mjs';
import { connectNativeMemoryProbe, summarizeNativeProfile } from './lib/renderer-native-memory-probe.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({ options: {
  exe: { type: 'string' }, out: { type: 'string' }, commit: { type: 'string' },
  'allocator-dumps': { type: 'boolean', default: false },
  'post-cycle-idle-ms': { type: 'string', default: '15000' },
  'allocator-smoke': { type: 'boolean', default: false },
  'native-sampling': { type: 'boolean', default: false },
}, strict: true });
assert.equal(process.platform, 'win32');
assert(values.exe && values.out && /^[a-f0-9]{7,40}(?:[-+][\w.-]+)?$/.test(values.commit ?? ''),
  'Required: --exe PRODUCTION_T581E2E_EXE --commit EXACT_BUILD_COMMIT --out NEW_DIRECTORY');
const exe = path.resolve(values.exe), out = path.resolve(values.out);
const postCycleIdleMs=Number(values['post-cycle-idle-ms']);
assert(Number.isInteger(postCycleIdleMs)&&postCycleIdleMs>=1000&&postCycleIdleMs<=15000);
assert(!values['allocator-smoke']||values['allocator-dumps'],'allocator-smoke requires allocator-dumps');
assert(!values['native-sampling']||(values['allocator-dumps']&&values['allocator-smoke']),'native-sampling requires the bounded two-cycle allocator smoke');
const cycleCount=values['allocator-smoke']?2:36;
await mkdir(out, { recursive: false });
const hash = raw => createHash('sha256').update(raw).digest('hex');
const seedFile = path.join(root, 'docs/review/evidence/2026-11-16-windows-additional/memory-seed.httpsession');
const source = await readFile(seedFile);
const files = [];
for (const { name, doc } of importMemoryDocuments(JSON.parse(source).transactions[0], 'body-rich', 36)) {
  const raw = JSON.stringify(doc), file = path.join(out, name);
  await writeFile(file, raw);
  files.push({ file, name, sha256: hash(raw), rows: doc.transactions.length, selectedId: doc.selectedId });
}
const portProbe = createServer();
await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve));
const port = portProbe.address().port;
await new Promise(resolve => portProbe.close(resolve));
const descriptorPath = path.join(out, '.private-controller.json');
const report = {
  schemaVersion: 1, scope: values['native-sampling'] ? 'Owned two-cycle native allocation sampling request; not complete allocator coverage or acceptance' : values['allocator-smoke'] ? 'Two-cycle allocator provider smoke only; not saturated history or native acceptance' : values['allocator-dumps'] ? 'Owned instrumented Windows import with allocator counters; not allocation stacks or native acceptance' : 'Owned instrumented Windows body-rich import; aggregate counters only; not allocator attribution',
  instrumented: true, nativeAcceptance: false, forcedGC: false, trim: false,
  nodeVersion: process.version,
  sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  sourceSha256: Object.fromEntries(await Promise.all([
    'scripts/diagnose-windows-import-memory.mjs', 'scripts/lib/renderer-memory-probe.mjs', 'scripts/lib/renderer-allocator-probe.mjs',
    'scripts/lib/import-memory-fixtures.mjs', 'scripts/lib/renderer-native-memory-probe.mjs', 'scripts/acceptance/layout/sample-owned-debug-tree.ps1',
    'scripts/acceptance/layout/sample-owned-process-tree.ps1',
  ].map(async file => [file, hash(await readFile(path.join(root, file)))]))),
  binarySha256: hash(await readFile(exe)), buildCommit: values.commit,
  sourceFixtureSha256: hash(source), protocol: { cycles: cycleCount, warmupCycles: values['allocator-smoke']?0:28, measuredCycles: values['allocator-smoke']?2:8,
    opensPerCycle: 3, rowsPerFile: 128, workspaceCapacity: 80, settleAfterOpenSeconds: 3, postCycleIdleSeconds: postCycleIdleMs/1000 },
  allocatorDumps: values['allocator-dumps'],
  allocatorSmoke: values['allocator-smoke'],
  nativeSamplingRequested: values['native-sampling'],
  files: files.map(({ file: _private, ...publicFields }) => publicFields), cycles: [], completed: false,
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const identities = new Map();
let app, descriptor, call, nativeSampler, nativeSamplingStarted=false, rootStart = '', rendererIdentity = '', sequence = 0, launchError;
async function control(command, params = {}) {
  const id = `diagnostic-${++sequence}`;
  const response = await fetch(descriptor.url, { method: 'POST', redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${descriptor.token}` },
    body: JSON.stringify({ id, command, params }), signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert(result.ok && result.id === id, 'Owned diagnostic controller refused command');
  return result.result;
}
async function sample() {
  assert.equal(app.exitCode, null); assert.equal(app.signalCode, null);
  const args = ['-NoProfile', '-File', path.join(root, 'scripts/acceptance/layout/sample-owned-debug-tree.ps1'),
    '-RootProcessId', String(app.pid), '-ExpectedExecutable', exe, '-DebugPort', String(port)];
  if (rootStart) args.push('-ExpectedStartTime', rootStart);
  const startedEpochMs = Date.now();
  const owned = verifyOwnedDebugSample(JSON.parse(execFileSync('powershell.exe', args,
    { encoding: 'utf8', timeout: 20000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })));
  if(values['allocator-dumps']&&rendererIdentity)assert.equal(owned.members.find(member=>member.role==='renderer').identity,rendererIdentity,'Owned renderer start identity changed during allocator diagnosis');
  rootStart = owned.rootStartTime;
  const processCapturedEpochMs = Date.now();
  const members = owned.members.map(({ identity, ...metrics }) => {
    if (!identities.has(identity)) identities.set(identity, identities.size + 1);
    return { ordinal: identities.get(identity), ...metrics };
  });
  const aggregate = await readRendererMemory(call);
  const finishedEpochMs = Date.now();
  return { startedEpochMs, processCapturedEpochMs, finishedEpochMs, sampleSpanMs: finishedEpochMs - startedEpochMs,
    members, ...aggregate };
}
try {
  app = spawn(exe, ['--automation-descriptor', descriptorPath], {
    env: { ...process.env, ARCHSCOPE_E2E_CDP_PORT: String(port) },
    // Ownership validation requires an actual visible native window.
    stdio: ['ignore', 'ignore', 'ignore'], windowsHide: false,
  });
  app.once('error', error => { launchError = error; });
  for (let attempt = 0; attempt < 120; attempt++) {
    if (launchError) throw launchError;
    assert.equal(app.exitCode, null);
    try { descriptor = JSON.parse(await readFile(descriptorPath)); if (descriptor.pid === app.pid) break; } catch {}
    await delay(250);
  }
  assert.equal(descriptor?.pid, app.pid); assert.equal(descriptor.schemaVersion, 1);
  assert.match(descriptor.token, /^[a-f0-9]{64}$/);
  const endpoint = new URL(descriptor.url);
  assert(endpoint.protocol === 'http:' && endpoint.hostname === '127.0.0.1' && endpoint.port &&
    endpoint.pathname === '/v1/control' && !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash);
  assert.equal((await control('capabilities')).buildCommit, values.commit);
  let targets;
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
      assert.equal(response.status, 200); targets = await response.json();
      if (targets.some(target => target.type === 'page' && new URL(target.url).hostname === 'wails.localhost')) break;
    } catch {}
    await delay(250);
  }
  const pages = targets?.filter(target => target.type === 'page' && new URL(target.url).hostname === 'wails.localhost') ?? [];
  assert.equal(pages.length, 1, 'Exactly one owned embedded page is required');
  const target = pages[0], ws = new URL(target.webSocketDebuggerUrl);
  assert.equal(ws.port, String(port)); assert.equal(ws.pathname, '/devtools/page/' + target.id);
  // The debug listener can precede the visible native window. Keep the same
  // startup settling interval as the ordinary runner before checking ownership.
  await delay(10000);
  // Prove listener ownership before opening the numeric CDP connection.
  const ownerArgs = ['-NoProfile', '-File', path.join(root, 'scripts/acceptance/layout/sample-owned-debug-tree.ps1'),
    '-RootProcessId', String(app.pid), '-ExpectedExecutable', exe, '-DebugPort', String(port)];
  const owner = verifyOwnedDebugSample(JSON.parse(execFileSync('powershell.exe', ownerArgs,
    { encoding: 'utf8', timeout: 20000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })));
  rootStart = owner.rootStartTime;
  rendererIdentity=owner.members.find(member=>member.role==='renderer').identity;
  const rendererPID=Number(rendererIdentity.split('/')[0]);
  call = values['allocator-dumps'] ? await connectAllocatorMemoryProbe(ws.href,rendererPID) : await connectMemoryProbe(ws.href);
  report.baseline = await sample();
  if(values['native-sampling']) {
    nativeSampler=await connectNativeMemoryProbe(ws.href);
    try {await nativeSampler.start();nativeSamplingStarted=true;}
    catch(error){report.nativeSampling={availability:'UNKNOWN',forcedGC:false,methodErrorCode:Number.isSafeInteger(error.code)?error.code:null};}
  }
  if(values['allocator-smoke']){await call.startTrace();await call.requestDump('baseline');}
  for (let cycle = 1; cycle <= cycleCount; cycle++) {
    const opens = [];
    for (const file of files.slice((cycle - 1) * 3, cycle * 3)) {
      const opened = await control('open', { path: file.file });
      assert.equal(opened.transactions, file.rows); assert.equal(opened.selectedId, file.selectedId);
      opens.push({ rows: file.rows, selectedIdMatches: true }); await delay(3000);
    }
    await delay(postCycleIdleMs);
    const settled = await sample();
    if(values['allocator-dumps']&&!values['allocator-smoke']&&cycle===28){await call.startTrace();await call.requestDump('cycle-28');}
    if(values['allocator-dumps']&&cycle===cycleCount){await call.requestDump('cycle-'+cycle);report.allocator=await call.stopTrace();
      if(values['allocator-smoke'])await writeFile(path.join(out,'.private-dump-identifiers.json'),JSON.stringify(call.privateDumpIdentifiers(),null,2));}
    if(nativeSamplingStarted&&cycle===cycleCount) {
      let profile;
      try {profile=await nativeSampler.read();report.nativeSampling=summarizeNativeProfile(profile);}
      catch(error){report.nativeSampling={availability:'UNKNOWN',forcedGC:false,methodErrorCode:Number.isSafeInteger(error.code)?error.code:null};}
      // Revalidate the same exact renderer after profile collection.
      await sample();report.nativeSampling.ownedRendererStartVerifiedAfterProfile=true;
      if(profile){const raw=JSON.stringify(profile);assert(Buffer.byteLength(raw)<=8*1024*1024);
        await writeFile(path.join(out,'.private-native-sampling.json'),raw);report.nativeSampling.privateProfileSha256=hash(raw);}
    }
    report.cycles.push({ cycle, warmup: !values['allocator-smoke']&&cycle <= 28, opens, settled });
    await writeFile(path.join(out, 'progress.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ cycle, instrumented: true, heapUsed: settled.heap?.used ?? null,
      nodes: settled.dom?.nodes ?? null, rendererPrivateBytes: settled.members.find(m => m.role === 'renderer')?.privateBytes ?? null }));
  }
  for (const file of files) assert.equal(hash(await readFile(file.file)), file.sha256);
  report.sourceFilesUnchanged = true; report.completed = true;
} catch (error) {
  report.failure = 'Owned numeric diagnosis did not complete; private details retained locally';
  await writeFile(path.join(out, '.private-failure.txt'), String(error.stack ?? error)); process.exitCode = 1;
} finally {
  try { await nativeSampler?.close(); }
  catch { report.nativeSamplingCleanupError='Native sampling stop failed; owned app is stopped below'; process.exitCode=1; }
  try { await call?.close(); }
  catch { report.traceCleanupError='Allocator trace completion failed; owned app is still stopped below'; process.exitCode=1; }
  if (app?.pid && app.exitCode === null && app.signalCode === null) {
    const exited = new Promise(resolve => app.once('exit', resolve)); app.kill();
    await Promise.race([exited, delay(5000)]);
  }
  report.ownedAppStopped = !!app && (app.exitCode !== null || app.signalCode !== null);
  if (!report.ownedAppStopped) process.exitCode = 1;
  await writeFile(path.join(out, 'result.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ completed: report.completed, cycles: report.cycles.length,
    instrumented: true, nativeAcceptance: false, ownedAppStopped: report.ownedAppStopped }));
}

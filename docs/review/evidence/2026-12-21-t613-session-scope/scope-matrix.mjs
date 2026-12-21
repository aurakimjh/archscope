import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [phase, arch, attempt] = process.argv.slice(2);
assert(process.platform === 'win32' && ['service', 'full'].includes(phase) && ['amd64', '386'].includes(arch));
assert.match(attempt, /^[a-f0-9]{12}$/);
const root = 'C:\\ArchScopeLab\\scope-t613-retest';
const output = path.join(root, phase + '-' + arch + '-' + attempt);
const appFile = path.join(root, 'scope-' + arch + '.exe');
const fixture = path.join(root, 'scope-client.exe');
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const hash = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const build = await read(path.join(root, 'build.json'));
const report = {
  schemaVersion: 1, phase, arch, source: build.source, executableSha256: await hash(appFile),
  captureBodies: false, passed: false, scopes: [],
};
assert.match(build.source, /^[a-f0-9]{40}$/);
assert.equal(report.executableSha256, build[arch]);
await mkdir(output);

function ps(script) {
  const code = "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; " + script;
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], {
    encoding: 'utf8', windowsHide: true, timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

async function waitFor(label, check, timeout = 20000) {
  const end = Date.now() + timeout;
  do {
    const value = await check();
    if (value) return value;
    await delay(150);
  } while (Date.now() < end);
  throw Error('Timed out waiting for ' + label);
}

async function readWhenAvailable(file) {
  try { return await read(file); }
  catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
}

const rule = 'ArchScopeT613Scope-' + randomBytes(10).toString('hex');
const roleDir = role => path.join(root, role);
const roles = phase === 'full' ? ['service', 'current', 'other'] : ['service', 'current'];
const clients = new Map();
let app, appExited, local, localExited, controller, active, createdRule;
let sequence = 0;

async function call(command, params = {}, expectedError) {
  const id = 'scope-' + (++sequence);
  const response = await fetch(controller.url, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + controller.token, Connection: 'close' },
    body: JSON.stringify({ id, command, params }),
  });
  const data = await response.json();
  assert.equal(data.id, id);
  if (expectedError) {
    assert.equal(data.ok, false);
    assert.match(JSON.stringify(data.error), expectedError);
    return;
  }
  assert(response.ok && data.ok, command + ' failed: ' + JSON.stringify(data.error ?? data.message ?? null));
  return data.result;
}

async function send(role, id) {
  const dir = roleDir(role);
  await writeFile(path.join(dir, id + '.pending'), '', { flag: 'wx' });
  const request = path.join(dir, id + '.send');
  await rename(path.join(dir, id + '.pending'), request);
  try {
    const reply = await waitFor(id + ' response', async () => {
      const failure = await readWhenAvailable(path.join(dir, 'client-error.json'));
      if (failure) throw Error(role + ' fixture exited: ' + failure.error);
      return readWhenAvailable(path.join(dir, id + '.json'));
    });
    assert.deepEqual(reply, { id, status: 200, exactBody: true });
  } finally {
    await rm(request, { force: true });
  }
}

function rowEvidence(row) {
  const { method, url, statusCode, state, process, request, response } = row;
  return {
    id: row.id, method, url, statusCode, state, key: process.key, attribution: process.attribution,
    windowsSessionId: process.windowsSessionId, image: process.name,
    requestBody: request.bodyPreview ?? '', responseBody: response.bodyPreview ?? '',
  };
}

async function verifyScope(name, selection, expected) {
  const options = {
    backend: 'windows_transparent', listenAddress: '127.0.0.1:0', captureBodies: false,
    retentionRows: 128, liveWindow: 128,
  };
  if (selection) await call('attach', { processes: [clients.get(selection).key] });
  else options.processScope = name + '_session' + (name === 'all' ? 's' : '');
  active = await call('start', options);
  assert.equal(active.state, 'running');
  if (name === 'current') assert.equal(active.scopeSessionId, clients.get('current').session);
  const port = ps(String.raw`
$listeners=@(Get-NetTCPConnection -OwningProcess ${app.pid} -State Listen | Where-Object LocalAddress -eq '0.0.0.0')
if($listeners.Count -ne 1){throw 'Expected one transparent relay'}
$port=$listeners[0].LocalPort
Set-NetFirewallRule -Name '${rule}' -LocalPort $port -PolicyStore PersistentStore | Out-Null
$r=Get-NetFirewallRule -Name '${rule}' -PolicyStore ActiveStore
$a=$r|Get-NetFirewallAddressFilter
$binding=$r|Get-NetFirewallInterfaceFilter
$p=$r|Get-NetFirewallPortFilter
$program=$r|Get-NetFirewallApplicationFilter
if ($a.LocalAddress -ne '192.168.56.93' -or $a.RemoteAddress -ne '192.168.56.1' -or $binding.InterfaceAlias -ne (Get-NetIPAddress -IPAddress '192.168.56.93').InterfaceAlias -or $p.Protocol -ne 'TCP' -or $p.LocalPort -ne $port -or $program.Program -ne '${appFile}' -or $r.Direction -ne 'Inbound' -or $r.Action -ne 'Allow') { throw 'Unexpected firewall scope' }
$port
`);
  assert.match(port, /^\d+$/);
  const token = randomBytes(6).toString('hex');
  const sent = [];
  for (const round of [1, 2]) {
    for (const role of roles) {
      const id = [selection ? 'selected' : name, token, role, round].join('-');
      await send(role, id);
      sent.push({ id, role, captured: expected.includes(role) });
    }
  }
  const count = expected.length * 2;
  const optionsForRead = { sessionId: active.sessionId };
  await waitFor('committed requests', async () => (await call('stats', optionsForRead)).persisted >= count);
  const stopped = await call('stop', optionsForRead);
  assert.equal(stopped.state, 'finalized');
  const stats = await call('stats', optionsForRead);
  assert.equal(stats.captured, count);
  assert.equal(stats.persisted, count);
  assert.equal(stats.dropped, 0);
  const listed = await call('list', { ...optionsForRead, limit: 20 });
  assert.equal(listed.items.length, count);
  const records = await Promise.all(listed.items.map(({ transaction }) => call('detail', { ...optionsForRead, id: transaction.id })));
  const matches = sent.filter(entry => entry.captured);
  for (const [index, row] of records.entries()) {
    const entry = matches[index];
    const client = clients.get(entry.role);
    assert.deepEqual(rowEvidence(row), {
      id: row.id, method: 'GET', url: 'http://192.168.56.1/scope/' + entry.id, statusCode: 200, state: 'complete',
      key: client.key, attribution: 'confirmed', windowsSessionId: client.session,
      image: 'scope-client.exe', requestBody: '', responseBody: '',
    });
  }
  const destination = path.join(output, [name, selection ?? 'all'].join('-') + '.httpsession');
  const selectedId = records[0].id;
  assert.equal(await call('save', { source: optionsForRead, destination, format: 'session', scope: 'all', selectedId }), count);
  const exported = await read(destination);
  const rolling = path.join(active.storePath, 'rolling');
  const files = (await readdir(rolling)).filter(name => /^\d{20}\.json$/.test(name)).sort();
  const committed = await Promise.all(files.map(async name => (await read(path.join(rolling, name))).transaction));
  assert.deepEqual(committed.map(rowEvidence), records.map(rowEvidence));
  assert.deepEqual(exported.transactions.map(rowEvidence), committed.map(rowEvidence));
  assert.deepEqual(await call('open', { path: destination }), { transactions: count, selectedId });
  report.scopes.push({
    scope: selection ? 'selected' : options.processScope, selectedRole: selection, attempted: sent.length,
    directHttp200: sent.length, captured: count, dropped: stats.dropped, exactPidStartAndWindowsSession: true,
    capturedRoles: expected, bypassedRoles: roles.filter(role => !expected.includes(role)),
    committedAndReopenedRowsMatch: true, exportSha256: await hash(destination),
    fixtureIDs: sent.map(entry => entry.id),
  });
  active = null;
}

try {
  const ready = await read(path.join(root, 'ready.json'));
  assert(ready.noDefaultRoute && ready.primarySession > 0);
  await rm(path.join(roleDir('current'), 'ready.json'), { force: true });
  await rm(path.join(roleDir('current'), 'client-error.json'), { force: true });
  local = spawn(fixture, ['current'], { cwd: root, windowsHide: true, stdio: 'ignore' });
  localExited = once(local, 'exit');
  for (const role of roles) {
    const id = await waitFor(role + ' process', () => readWhenAvailable(path.join(roleDir(role), 'ready.json')));
    assert(id.pid > 0 && id.startTime && Number.isInteger(id.session));
    clients.set(role, { key: { pid: id.pid, startTime: id.startTime }, session: id.session });
  }
  const scm = JSON.parse(ps("Get-CimInstance Win32_Service -Filter \"Name='ArchScopeT613ScopeClient'\" | Select-Object ProcessId,State,StartName | ConvertTo-Json -Compress"));
  assert.equal(scm.ProcessId, clients.get('service').key.pid);
  assert.equal(scm.State, 'Running');
  assert.match(scm.StartName, /LocalService$/i);
  assert.equal(clients.get('service').session, 0);
  assert.equal(clients.get('current').key.pid, local.pid);
  assert.equal(clients.get('current').session, ready.primarySession);
  if (clients.has('other')) {
    assert(clients.get('other').session > 0 && clients.get('other').session !== ready.primarySession);
  }
  report.windowsSessions = Object.fromEntries([...clients].map(([role, client]) => [role, client.session]));
  report.serviceScmPidAndLocalServiceMatch = true;
  const base = randomBytes(6).toString('hex');
  for (const role of roles) {
    const id = 'base-' + base + '-' + role + '-1';
    await send(role, id);
    (report.baselineFixtureIDs ??= []).push(id);
  }
  ps(String.raw`
$program='${appFile}'
$ip=Get-NetIPAddress -IPAddress '192.168.56.93'
if($ip.PrefixLength -ne 24 -or @(Get-NetRoute | Where-Object DestinationPrefix -in '0.0.0.0/0','::/0').Count){throw 'Unexpected guest route'}
$blocked=@(Get-NetFirewallApplicationFilter -Program $program -PolicyStore ActiveStore -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Action -eq 'Block' })
if($blocked.Count){throw 'Test executable has an active block rule'}
New-NetFirewallRule -Name '${rule}' -DisplayName 'ArchScope T-613 scope peer' -Direction Inbound -Action Allow -Protocol TCP -Program $program -LocalAddress '192.168.56.93' -RemoteAddress '192.168.56.1' -InterfaceAlias $ip.InterfaceAlias -Profile Any -EdgeTraversalPolicy Block -PolicyStore PersistentStore | Out-Null
`);
  createdRule = true;
  const descriptor = path.join(output, 'controller.private.json');
  const dll = path.join('C:\\ArchScopeLab', 'WinDivert', arch === 'amd64' ? 'x64' : 'x86', 'WinDivert.dll');
  app = spawn(appFile, ['--automation-descriptor', descriptor], {
    cwd: root, stdio: 'ignore', env: { ...process.env, ARCHSCOPE_WINDIVERT_DLL: dll },
  });
  appExited = once(app, 'exit');
  controller = await waitFor('desktop controller', async () => {
    assert.equal(app.exitCode, null);
    return readWhenAvailable(descriptor);
  }, 30000);
  assert.equal(controller.pid, app.pid);
  assert.match(controller.token, /^[a-f0-9]{64}$/);
  const target = new URL(controller.url);
  assert.equal(target.href, 'http://127.0.0.1:' + target.port + '/v1/control');
  assert.equal((await call('capabilities')).buildCommit, build.source);
  const listing = await call('processes');
  for (const client of clients.values()) {
    const process = listing.find(entry => entry.key.pid === client.key.pid);
    assert.deepEqual(process?.key, client.key);
    assert.equal(process.windowsSessionId, client.session);
  }
  await call('attach', { processes: [{ ...clients.get('service').key, startTime: '2000-01-01T00:00:00Z' }] }, /identity changed or is unavailable/);
  report.staleServiceStartRejected = true;
  await verifyScope('all', undefined, roles);
  await verifyScope('current', undefined, ['current']);
  await verifyScope('selected', 'service', ['service']);
  if (phase === 'full') await verifyScope('selected', 'other', ['other']);
  report.passed = true;
} catch (error) {
  report.error = error.message;
  throw error;
} finally {
  if (active && controller) await call('stop', { sessionId: active.sessionId }).catch(() => {});
  if (app && app.exitCode === null) app.kill();
  if (appExited) await appExited.catch(() => {});
  if (local && local.exitCode === null) local.kill();
  if (localExited) await localExited.catch(() => {});
  try {
    if (createdRule) {
      report.remainingScopedRules = Number(ps(String.raw`
Get-NetFirewallRule -Name '${rule}' -PolicyStore PersistentStore | Remove-NetFirewallRule
@(Get-NetFirewallRule -Name '${rule}' -PolicyStore ActiveStore -ErrorAction SilentlyContinue).Count
`));
      assert.equal(report.remainingScopedRules, 0);
    }
  } catch (error) {
    report.passed = false;
    report.cleanupError = error.message;
    throw error;
  } finally {
    await writeFile(path.join(root, 'result-' + phase + '-' + arch + '-' + attempt + '.json'), JSON.stringify(report, null, 2) + '\n');
  }
}

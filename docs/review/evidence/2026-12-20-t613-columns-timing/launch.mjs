import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [exeArg, fileArg, profileArg, run] = process.argv.slice(2);
assert.match(run, /^[a-z0-9-]+$/);
const executable = path.resolve(exeArg), fixture = path.resolve(fileArg), profile = path.resolve(profileArg);
await mkdir(profile, {recursive:true});
const out = path.join(profile, run);
await mkdir(out);
const descriptorPath = path.join(profile, `.private-controller-${run}.json`);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const fixtureHash = await sha(fixture);
const app = spawn(executable, ['--automation-descriptor', descriptorPath], {stdio:'ignore',windowsHide:false});
const exited = new Promise(resolve => app.once('exit', (code, signal) => resolve({code,signal})));
let descriptor;
try {
  for (let i=0;i<200;i++) {
    assert.equal(app.exitCode,null);
    try { descriptor=await read(descriptorPath); if (descriptor.pid === app.pid) break; } catch { /* Startup. */ }
    await new Promise(resolve => setTimeout(resolve,100));
  }
  assert.equal(descriptor?.pid,app.pid);
  const endpoint = new URL(descriptor.url);
  assert(endpoint.protocol==='http:' && endpoint.hostname==='127.0.0.1' && endpoint.pathname==='/v1/control');
  const call = async (command, params) => {
    const response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${descriptor.token}`},
      body:JSON.stringify({id:command,command,params}),signal:AbortSignal.timeout(30000)});
    const result = await response.json();
    assert(response.ok && result.ok, result.error ?? String(response.status));
    return result.result;
  };
  await new Promise(resolve => setTimeout(resolve,5500));
  const {buildCommit}=await call('capabilities');
  const opened=await call('open',{path:fixture});
  assert.deepEqual(opened,{transactions:6,selectedId:'timing-slow-503'});
  const receipt={buildCommit,binarySha256:await sha(executable),fixtureSha256:fixtureHash,opened};
  await writeFile(path.join(out,'ready.json'),JSON.stringify(receipt));
  console.log(JSON.stringify(receipt));
  while (app.exitCode===null && app.signalCode===null) {
    try { await access(path.join(out,'.stop')); break; } catch(error) { if(error.code!=='ENOENT') throw error; }
    await new Promise(resolve=>setTimeout(resolve,250));
  }
} finally {
  if(app.exitCode===null && app.signalCode===null) app.kill();
  await writeFile(path.join(out,'lifecycle.json'),JSON.stringify(await exited));
  assert.equal(await sha(fixture),fixtureHash);
}

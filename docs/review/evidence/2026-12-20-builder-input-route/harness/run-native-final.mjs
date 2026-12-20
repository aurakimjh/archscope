import {spawn,execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
const task='C:/workspace/archscope/.tmp/t613-pointer-route-20261220';
const [profileName,runName,mode='open']=process.argv.slice(2);
assert(/^[a-z0-9-]+$/.test(profileName)&&/^[a-z0-9-]+$/.test(runName)&&['open','resume'].includes(mode));
const profile=path.join(task,profileName),out=path.join(profile,runName),exe=path.join(task,'native-pointer-final-amd64.exe'),fixture=path.join(task,'source.httpsession');
await mkdir(profile,{recursive:true});await mkdir(out,{recursive:false});
const hash=data=>createHash('sha256').update(data).digest('hex');
const manifest={binarySha256:hash(await readFile(exe)),fixtureSha256:hash(await readFile(fixture))};
if(mode==='open')await writeFile(path.join(profile,'profile-manifest.json'),JSON.stringify(manifest));
else assert.deepEqual(JSON.parse(await readFile(path.join(profile,'profile-manifest.json'))),manifest);
// The descriptor stays directly in this owned profile so both runs reuse its
// isolated .archscope-webview2 storage. Each run's ownership evidence is separate.
const descriptorPath=path.join(profile,`.private-controller-${runName}.json`);
const app=spawn(exe,['--automation-descriptor',descriptorPath],{stdio:'ignore',windowsHide:false});
let d,owner,stopRequested=false;const delay=ms=>new Promise(r=>setTimeout(r,ms));
const ended=new Promise(resolve=>app.once('exit',(code,signal)=>resolve({code,signal,observedAt:new Date().toISOString()})));
try {
 for(let i=0;i<160;i++){assert.equal(app.exitCode,null);try{d=JSON.parse(await readFile(descriptorPath));if(d.pid===app.pid)break;}catch{}await delay(100);}
 assert.equal(d.pid,app.pid);const url=new URL(d.url);assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/v1/control');await delay(8000);
 owner=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe],{encoding:'utf8',windowsHide:true}));
 await writeFile(path.join(out,'.private-owner.json'),JSON.stringify({pid:app.pid,executable:exe,start:owner.rootStartTime,members:owner.members}));
 if(mode==='open'){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${d.token}`},body:JSON.stringify({id:'open-owned-source',command:'open',params:{path:fixture}}),signal:AbortSignal.timeout(60000)});
  const result=await response.json();assert(response.ok&&result.ok&&result.result.transactions===12&&result.result.selectedId==='t613-native-0');
 }
 await writeFile(path.join(out,'ready.json'),JSON.stringify({...manifest,mode,profileName,runName}));console.log(JSON.stringify({ready:true,profileName,runName,mode,...manifest}));
 while(app.exitCode===null&&app.signalCode===null){try{await access(path.join(out,'.private-done'));stopRequested=true;break;}catch{}await delay(250);}
 assert.equal(hash(await readFile(fixture)),manifest.fixtureSha256);
} finally {
 const runnerStoppedApp=app.exitCode===null&&app.signalCode===null;
 if(runnerStoppedApp){if(owner)execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe,'-ExpectedStartTime',owner.rootStartTime],{windowsHide:true,stdio:'ignore'});app.kill();}
 await writeFile(path.join(out,'lifecycle.json'),JSON.stringify({...await ended,stopRequested,runnerStoppedApp}));
}

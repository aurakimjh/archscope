import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const [exe,fixture,out]=process.argv.slice(2).map(p=>path.resolve(p));
assert(exe&&fixture&&out);await mkdir(out,{recursive:false});
const descriptorPath=path.join(out,'.private-controller.json');
const app=spawn(exe,['--automation-descriptor',descriptorPath],{stdio:'ignore',windowsHide:false});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let d,owner;
try{
 for(let i=0;i<120;i++){assert.equal(app.exitCode,null);try{d=JSON.parse(await readFile(descriptorPath));if(d.pid===app.pid)break;}catch{}await delay(250);}
 assert.equal(d.pid,app.pid);const url=new URL(d.url);assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/v1/control');await delay(8000);
 owner=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe],{encoding:'utf8',windowsHide:true}));
 await writeFile(path.join(out,'.private-owner.json'),JSON.stringify({pid:app.pid,executable:exe,start:owner.rootStartTime,members:owner.members}));
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${d.token}`},body:JSON.stringify({id:'native-open',command:'open',params:{path:fixture}}),signal:AbortSignal.timeout(60000)});const result=await response.json();assert(response.ok&&result.ok);
 console.log(JSON.stringify({ready:true,rows:result.result.transactions,binarySha256:createHash('sha256').update(await readFile(exe)).digest('hex')}));
 while(app.exitCode===null&&app.signalCode===null){try{await access(path.join(out,'.private-done'));break;}catch{}await delay(500);}
}finally{if(app.exitCode===null&&app.signalCode===null){if(owner)execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe,'-ExpectedStartTime',owner.rootStartTime],{windowsHide:true,stdio:'ignore'});app.kill();}}

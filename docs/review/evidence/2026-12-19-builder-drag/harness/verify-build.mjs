import {spawn,execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const task='C:/workspace/archscope/.tmp/t613-builder-drag-20261219';
const arch=process.argv[2];assert(['amd64','386'].includes(arch));
const out=path.join(task,`metadata-${arch}`);await mkdir(out,{recursive:false});
const exe=path.join(task,`production-${arch}.exe`),descriptor=path.join(out,'.private-controller.json');
const app=spawn(exe,['--automation-descriptor',descriptor],{stdio:'ignore',windowsHide:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let d,owner;
try {
 for(let i=0;i<400;i++){assert.equal(app.exitCode,null);try{d=JSON.parse(await readFile(descriptor));if(d.pid===app.pid)break;}catch{}await delay(25);}
 assert.equal(d.pid,app.pid);const url=new URL(d.url);assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/v1/control');
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${d.token}`},body:JSON.stringify({id:'verify-build',command:'capabilities'}),signal:AbortSignal.timeout(30000)});
 const result=await response.json();assert(response.ok&&result.ok&&result.result.buildCommit==='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1');
 owner=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe],{encoding:'utf8',windowsHide:true}));
 await writeFile(path.join(out,'.private-before-stop.json'),JSON.stringify(owner));
 const receipt={arch,buildCommit:result.result.buildCommit,binarySha256:createHash('sha256').update(await readFile(exe)).digest('hex'),method:'Authenticated loopback capabilities read from the exact immutable production executable; no capture or UI commands'};
 await writeFile(path.join(out,'build-readback.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
}finally{if(app.exitCode===null&&app.signalCode===null){if(owner)execFileSync('powershell.exe',['-NoProfile','-File','scripts/acceptance/layout/sample-owned-process-tree.ps1','-RootProcessId',String(app.pid),'-ExpectedExecutable',exe,'-ExpectedStartTime',owner.rootStartTime],{windowsHide:true,stdio:'ignore'});app.kill();}}

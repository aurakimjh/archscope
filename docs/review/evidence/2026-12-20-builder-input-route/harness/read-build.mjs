import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='C:/workspace/archscope/.tmp/t613-pointer-route-20261220';
const d=JSON.parse(await readFile(root+'/final-manual/.private-controller-run-01.json'));
const url=new URL(d.url);assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/v1/control');
const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${d.token}`},body:JSON.stringify({id:'input-route-build',command:'capabilities'}),signal:AbortSignal.timeout(30000)});
const result=await response.json();assert(response.ok&&result.ok&&result.result.buildCommit==='e948fd86-native-pointer-final');
await writeFile(root+'/runtime-build.json',JSON.stringify({buildCommit:result.result.buildCommit,method:'Authenticated loopback capabilities read; no UI or capture commands'}));
console.log(JSON.stringify({buildCommit:result.result.buildCommit}));

import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root='C:/workspace/archscope',task=path.join(root,'.tmp/t613-windows-20261219');
const arch=process.argv[2];assert(['amd64','386'].includes(arch));
const out=path.join(task,arch);await mkdir(out,{recursive:false});
const exe=path.join(task,`archscope-${arch}.exe`);
await copyFile(path.join(root,'.tmp/pdbfree-memory-fetch-20261219',`archscope-production-${arch}.exe`),exe);
const hash=data=>createHash('sha256').update(data).digest('hex');
const manifest=JSON.parse(await readFile(path.join(root,'docs/review/evidence/2026-12-19-memory-fetch/memory-protocol.json')));
assert.equal(hash(await readFile(exe)),manifest.binaries[arch]);
const requests=[];
const saveRequests=()=>writeFile(path.join(out,'.private-requests.json'),JSON.stringify(requests,null,2));
const origin=createServer(async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);const bytes=Buffer.concat(chunks);
  const entry={method:req.method,url:req.url,headers:req.headers,bytes:bytes.length,sha256:hash(bytes),bodyBase64:bytes.toString('base64'),completed:false,cancelled:false};requests.push(entry);await saveRequests();
  if(req.url.startsWith('/slow')){
    const timer=setTimeout(()=>{entry.completed=true;res.end('late-response');void saveRequests();},30000);
    res.on('close',()=>{clearTimeout(timer);entry.cancelled=!res.writableEnded;void saveRequests();});return;
  }
  if(req.url.startsWith('/redirect')){entry.completed=true;res.writeHead(302,{Location:'/final?marker=t613-redirect'});res.end();}
  else{entry.completed=true;res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({marker:'t613-builder-response',method:req.method,url:req.url,bytes:bytes.length,sha256:hash(bytes)}));}
  await saveRequests();
});
await new Promise(resolve=>origin.listen(0,'127.0.0.1',resolve));
const target=`http://127.0.0.1:${origin.address().port}`;
const template=JSON.parse(await readFile(path.join(root,'.tmp/pdbfree-memory-fetch-20261219/body-rich-amd64/synthetic-body-rich-000.httpsession')));
template.transactions=template.transactions.slice(0,12).map((row,i)=>{
  row.id=`t613-native-${i}`;row.method='POST';row.url=`${target}/echo?case=${i}`;row.path='/echo';row.query=`case=${i}`;row.host='127.0.0.1';row.comment='';row.starred=false;
  for(const side of ['request','response']){const body=`t613-original-${side}-${i}-한글`;row[side].bodyPreview=body;row[side].bodyStorage='inline';row[side].contentType='text/plain; charset=utf-8';row[side].bodySize=row[side].bodyDecoded=row[side].transferSize=Buffer.byteLength(body);row[side].headers=[{name:'Content-Type',value:'text/plain; charset=utf-8'},{name:'Content-Length',value:String(Buffer.byteLength(body))}];}
  return row;
});template.selectedId='t613-native-0';
const fixture=path.join(out,'native-builder.httpsession');await writeFile(fixture,JSON.stringify(template));
const upload=Buffer.concat([Buffer.from('t613-upload-한글\0'),Buffer.from(Array.from({length:65536},(_,i)=>i%256)),Buffer.from('\0t613-upload-end')]);
await writeFile(path.join(out,'synthetic-upload.bin'),upload);
const descriptorPath=path.join(out,'.private-controller.json');
const app=spawn(exe,['--automation-descriptor',descriptorPath],{stdio:'ignore',windowsHide:false});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let descriptor,sequence=0,owner;
async function control(command,params={}){const id=`native-${++sequence}`;const r=await fetch(descriptor.url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${descriptor.token}`},body:JSON.stringify({id,command,params}),signal:AbortSignal.timeout(60000)});const d=await r.json();assert(r.ok&&d.ok&&d.id===id);return d.result;}
try{
  for(let i=0;i<120;i++){assert.equal(app.exitCode,null);try{descriptor=JSON.parse(await readFile(descriptorPath));if(descriptor.pid===app.pid)break;}catch{}await delay(250);}
  assert.equal(descriptor.pid,app.pid);await delay(8000);
  owner=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-File',path.join(root,'scripts/acceptance/layout/sample-owned-process-tree.ps1'),'-RootProcessId',String(app.pid),'-ExpectedExecutable',exe],{encoding:'utf8',windowsHide:true}));
  await writeFile(path.join(out,'.private-owner.json'),JSON.stringify({pid:app.pid,executable:exe,start:owner.rootStartTime,members:owner.members}));
  const opened=await control('open',{path:fixture});assert.equal(opened.transactions,12);assert.equal(opened.selectedId,template.selectedId);
  const ready={arch,target,fixture,upload:path.join(out,'synthetic-upload.bin'),uploadBytes:upload.length,uploadSha256:hash(upload),fixtureSha256:hash(await readFile(fixture)),binarySha256:manifest.binaries[arch],productSourceCommit:manifest.sourceCommit};
  await writeFile(path.join(out,'ready.json'),JSON.stringify(ready,null,2));console.log(JSON.stringify({ready:true,arch,target,rows:12}));
  while(app.exitCode===null&&app.signalCode===null){try{await access(path.join(out,'.private-done'));break;}catch{}await delay(500);}
  assert.equal(hash(await readFile(fixture)),ready.fixtureSha256,'Builder changed original source file');
}finally{
  if(app.exitCode===null&&app.signalCode===null){if(owner)execFileSync('powershell.exe',['-NoProfile','-File',path.join(root,'scripts/acceptance/layout/sample-owned-process-tree.ps1'),'-RootProcessId',String(app.pid),'-ExpectedExecutable',exe,'-ExpectedStartTime',owner.rootStartTime],{windowsHide:true,stdio:'ignore'});app.kill();}
  origin.closeAllConnections();await new Promise(resolve=>origin.close(resolve));
}

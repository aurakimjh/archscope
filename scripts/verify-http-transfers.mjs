// Native production capture of synthetic loopback transfers. No CA install,
// global proxy, user files, external upload, or dump-policy override.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';

const {values}=parseArgs({options:{exe:{type:'string'},out:{type:'string'},'metadata-only':{type:'boolean',default:false}}});
assert.equal(process.platform,'win32');assert(values.exe&&values.out,'--exe and --out required');
const exe=path.resolve(values.exe),out=path.resolve(values.out);
await mkdir(out,{recursive:false});
const work=await mkdtemp(path.join(tmpdir(),'archscope-transfer-'));
const sha=data=>createHash('sha256').update(data).digest('hex');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const report={schemaVersion:1,binarySha256:sha(await readFile(exe)),captureBodies:!values['metadata-only'],cases:[],passed:false,rawScope:'semantic reconstruction; original header ordering and chunk framing are not retained',binaryScope:'transferred bytes verified by SHA256; capture retains binary size/status rather than arbitrary binary payload'};
const text=Buffer.from('synthetic request 청크\n'+'body|'.repeat(3000));
const stream=Buffer.from('data: 첫 이벤트\n\ndata: 둘째\n\ndata: 끝\n\n');
const file=Buffer.from(Array.from({length:6000},(_,i)=>i%256));
const large=Buffer.from('bounded-download|'.repeat(20000));
const boundary='archscope-fixture-boundary';
const multipart=Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="synthetic.bin"\r\nContent-Type: application/octet-stream\r\n\r\n`),file,Buffer.from(`\r\n--${boundary}--\r\n`)]);
const expected=new Map();
let releaseStream,streamReleased=false,child,descriptor,session;
const origin=http.createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);
  if(req.url==='/chunked'){
   assert.deepEqual(body,text);assert.equal(req.trailers['x-upload-final'],'finished');
   res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8',Trailer:'X-Download-Final'});
   res.write(text.subarray(0,11));res.flushHeaders();res.write(text.subarray(11));res.addTrailers({'X-Download-Final':'finished'});res.end();
  }else if(req.url==='/stream'){
   res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: 첫 이벤트\n\n');res.flushHeaders();
   await new Promise(resolve=>{releaseStream=resolve;});streamReleased=true;res.end('data: 둘째\n\ndata: 끝\n\n');
  }else if(req.url==='/file'){
   assert.deepEqual(body,multipart);res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="synthetic.bin"'});res.end(file);
  }else if(req.url==='/large'||req.url==='/gzip'){
   const wire=req.url==='/gzip'?gzipSync(large):large;
   res.writeHead(200,{'Content-Type':'text/plain',...(req.url==='/gzip'?{'Content-Encoding':'gzip'}:{})});
   for(let offset=0;offset<wire.length;offset+=37){res.write(wire.subarray(offset,offset+37));}res.end();
  }else if(req.url==='/interrupted'){
   const connection=req.socket;connection.write('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\n8\r\npartial!\r\n');connection.end();
  }else{res.writeHead(404);res.end();}
 }catch{res.writeHead(500);res.end('synthetic origin assertion failed');}
});
const call=async(command,params={})=>{
 const response=await fetch(descriptor.url,{method:'POST',headers:{Authorization:'Bearer '+descriptor.token,'Content-Type':'application/json'},body:JSON.stringify({id:randomUUID(),command,params}),signal:AbortSignal.timeout(30000)});
 assert.equal(response.status,200);const reply=await response.json();assert(reply.ok,command+' refused');return reply.result;
};
const transfer=(route,{payload=Buffer.alloc(0),chunked=false,contentType='text/plain',firstData}={})=>new Promise((resolve,reject)=>{
 const request=http.request({hostname:'127.0.0.1',port:Number(session.listenAddress.split(':').at(-1)),path:`http://127.0.0.1:${origin.address().port}${route}`,method:payload.length?'POST':'GET',headers:{Host:`127.0.0.1:${origin.address().port}`,'Content-Type':contentType,...(chunked?{Trailer:'X-Upload-Final'}:{'Content-Length':payload.length})},timeout:10000},response=>{
  const chunks=[];let first=true;
  response.on('data',chunk=>{try{if(first){first=false;firstData?.();}chunks.push(chunk);}catch(error){request.destroy(error);reject(error);}});
  response.once('error',error=>resolve({body:Buffer.concat(chunks),error:error.code??'read error',status:response.statusCode}));
  response.once('end',()=>resolve({body:Buffer.concat(chunks),status:response.statusCode,trailers:response.trailers}));
 });
 request.on('error',reject);request.on('timeout',()=>request.destroy(new Error('synthetic transfer timeout')));
 if(chunked){for(let offset=0;offset<payload.length;offset+=17)request.write(payload.subarray(offset,offset+17));request.addTrailers({'X-Upload-Final':'finished'});request.end();}else request.end(payload);
});
const record=(name,extra={})=>report.cases.push({name,status:'PASS',...extra});
try{
 child=spawn(exe,['--automation-descriptor',path.join(work,'control.json')],{stdio:'ignore'});
 let launchError;child.once('error',e=>launchError=e);
 for(let i=0;i<120;i++){if(launchError)throw launchError;assert.equal(child.exitCode,null);try{descriptor=JSON.parse(await readFile(path.join(work,'control.json'),'utf8'));break;}catch{}await delay(250);}
 assert.equal(descriptor?.pid,child.pid);assert.equal(descriptor.schemaVersion,1);assert.match(descriptor.token,/^[a-f0-9]{64}$/);
 const endpoint=new URL(descriptor.url);assert.equal(endpoint.hostname,'127.0.0.1');assert.equal(endpoint.protocol,'http:');assert.equal(endpoint.pathname,'/v1/control');assert(!endpoint.username&&!endpoint.password&&!endpoint.search&&!endpoint.hash);
 await delay(10000);const capabilities=await call('capabilities');report.buildCommit=capabilities.buildCommit;report.bodyGate=capabilities.contract.bodyCaptureGate;
 if(report.captureBodies)assert(capabilities.contract.bodyCaptureAvailable,'SEC-10 body capture unavailable; no policy override');
 const own=(await call('processes')).find(p=>p.key.pid===process.pid&&p.key.startTime);assert(own);
 await new Promise(resolve=>origin.listen(0,'127.0.0.1',resolve));
 session=await call('start',{backend:'explicit_proxy',processScope:'selected',allowedProcesses:[own.key],listenAddress:'127.0.0.1:0',captureBodies:report.captureBodies});
 const chunked=await transfer('/chunked',{payload:text,chunked:true});assert.equal(chunked.status,200);assert.deepEqual(chunked.body,text);assert.equal(chunked.trailers['x-download-final'],'finished');expected.set('/chunked',{request:text,response:text});record('chunked UTF8 upload/download and trailers',{payloadSha256:sha(text)});
 const streaming=transfer('/stream',{firstData(){assert.equal(streamReleased,false,'first stream event arrived after origin completion');releaseStream();}});
 const received=await streaming;assert.deepEqual(received.body,stream);expected.set('/stream',{response:stream});record('first SSE event arrives before origin completion',{payloadSha256:sha(stream)});
 const download=await transfer('/file',{payload:multipart,contentType:`multipart/form-data; boundary=${boundary}`});assert.equal(download.status,200);assert.deepEqual(download.body,file);expected.set('/file',{request:multipart,response:file,binary:true});record('multipart binary upload and attachment download',{uploadSha256:sha(multipart),downloadSha256:sha(file)});
 for(const route of ['/large','/gzip']){const reply=await transfer(route);assert.equal(reply.status,200);const wire=route==='/gzip'?gzipSync(large):large;assert.deepEqual(reply.body,wire);expected.set(route,{response:wire,prefix:large.subarray(0,256<<10)});record(route+' delivered complete despite capture prefix cap',{wireSha256:sha(wire),wireBytes:wire.length});}
 const interrupted=await transfer('/interrupted');assert(interrupted.error,'client incorrectly accepted an interrupted chunk stream');expected.set('/interrupted',{response:Buffer.from('partial!'),interrupted:true});record('interrupted chunk stream remains a client-visible failure');
 const stopped=await call('stop',{sessionId:session.sessionId});assert.equal(stopped.state,'finalized');
 const page=await call('list',{sessionId:session.sessionId,limit:100});assert.equal(page.items.length,expected.size);
 const details=[];
 for(const item of page.items){
  const tx=await call('detail',{sessionId:session.sessionId,id:item.transaction.id});const route=new URL(tx.url).pathname;const e=expected.get(route);assert(e);
  assert.deepEqual(tx.process.key,own.key);assert.equal(tx.process.attribution,'confirmed');assert.equal(tx.streamProvenance,'reconstructed_semantic');
  assert.equal(tx.state,e.interrupted?'failed':'complete');assert.equal(tx.response.bodySize,e.response.length);
  if(report.captureBodies){
   assert.equal(tx.response.bodyStorage,e.binary?'binary':e.interrupted||e.prefix?'truncated':'inline');
   if(!e.binary)assert.equal(tx.response.bodyPreview,(e.prefix??e.response).toString('utf8'));
   if(e.request){assert.equal(tx.request.bodySize,e.request.length);if(!e.binary)assert.equal(tx.request.bodyPreview,e.request.toString('utf8'));}
  }else assert.equal(tx.response.bodyStorage,'omitted');
  details.push(tx);
 }
 const stats=await call('stats',{sessionId:session.sessionId});assert.equal(stats.persisted,expected.size);assert.equal(stats.dropped,0);assert.equal(stats.unattributed,0);record('native capture identity, sizes, state, body/prefix and semantic provenance match on every request');
 const destination=path.join(work,'transfers.httpsession');await call('save',{source:{sessionId:session.sessionId},destination,format:'session',scope:'all',selectedId:details[0].id,ids:[]});
 const saved=JSON.parse(await readFile(destination,'utf8'));assert.equal(saved.transactions.length,details.length);
 for(const tx of details){const row=saved.transactions.find(r=>r.id===tx.id);assert.deepEqual(row.request,tx.request);assert.deepEqual(row.response,tx.response);}
 const opened=await call('open',{path:destination});assert.equal(opened.transactions,details.length);assert.equal(opened.selectedId,details[0].id);record('saved session preserves exact canonical messages and reopens selected request');
 report.stats={captured:stats.captured,persisted:stats.persisted,dropped:stats.dropped,unattributed:stats.unattributed};report.passed=true;
}catch(error){report.error=String(error);process.exitCode=1;}
finally{
 if(releaseStream&&!streamReleased)releaseStream();
 if(session&&descriptor)await call('stop',{sessionId:session.sessionId}).catch(()=>{});
 origin.closeAllConnections();await new Promise(resolve=>origin.close(resolve));
 if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(5000)]);}
 report.ownedDesktopExited=child?.exitCode!==null||child?.signalCode!==null;
 await writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}

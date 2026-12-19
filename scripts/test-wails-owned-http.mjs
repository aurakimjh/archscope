import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {Worker as NodeWorker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {callWailsOwnedHTTP} from '../apps/engine-native/cmd/archscope-app/frontend/wails-http-worker.mjs';
import {patchOwnedHTTP,anchor,route,ownedHTTPPlugin} from '../apps/engine-native/cmd/archscope-app/frontend/wails-owned-http-plugin.mjs';
const entry=new URL('../apps/engine-native/cmd/archscope-app/frontend/src/bridge/httpResponse.worker.mjs',import.meta.url).href;
class BrowserWorker {
  constructor(){this.terminations=0;this.worker=new NodeWorker(new URL('./fixtures/http-worker-node-bootstrap.mjs',import.meta.url),{workerData:{entry}});this.exited=new Promise(resolve=>this.worker.once('exit',resolve));this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',()=>this.onerror?.({preventDefault(){}}));this.worker.on('messageerror',()=>this.onmessageerror?.({}));}
  postMessage(value){this.worker.postMessage(value);}
  terminate(){this.terminations++;void this.worker.terminate();}
}
class RuntimeError extends Error {constructor(message){super(message);this.name='RuntimeError';}}
async function request(originURL,args={},windowName='main'){
  let worker;try{return await callWailsOwnedHTTP({originURL,clientId:'same-client',objectID:0,method:0,windowName,args},()=>worker=new BrowserWorker(),RuntimeError);}
  finally{if(worker){await worker.exited;assert.equal(worker.terminations,1);}}
}
async function server(handle,run){const s=createServer(handle);await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));try{await run(`http://127.0.0.1:${s.address().port}/wails/runtime`);}finally{s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}}
const collect=async req=>{const chunks=[];for await(const c of req)chunks.push(c);return Buffer.concat(chunks);};

test('actual HTTP worker preserves complete large JSON bodies, all values and original headers',async()=>{
  const raw='{"request":{"body":"'+'x'.repeat(900*1024)+'한글😀"},"response":{"body":"'+'y'.repeat(900*1024)+'"},"unknown":{"__proto__":{"kept":true},"n":-0,"wide":9007199254740993,"surrogate":"\\ud800","nul":"\\u0000"}}';
  let observed;
  await server(async(req,res)=>{observed={url:req.url,method:req.method,headers:req.headers,body:JSON.parse(await collect(req))};res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(raw);},async url=>assert.deepEqual(await request(url,{methodID:166476653,args:['synthetic.httpsession']}),JSON.parse(raw)));
  assert.equal(observed.url,'/wails/runtime');assert.equal(observed.method,'POST');
  assert.equal(observed.headers['x-wails-client-id'],'same-client');assert.equal(observed.headers['x-wails-window-name'],'main');
  assert.deepEqual(observed.body,{object:0,method:0,args:{methodID:166476653,args:['synthetic.httpsession']}});
});
test('actual HTTP worker retains upstream complete UTF-8 chunking and final response semantics',async()=>{
  const args={methodID:166476653,args:['한글😀'.repeat(200000)]};const chunks=[],headers=[];
  await server(async(req,res)=>{chunks.push(await collect(req));headers.push(req.headers);res.writeHead(200,{'Content-Type':'application/json'});res.end(Number(req.headers['x-wails-chunk-index'])===Number(req.headers['x-wails-chunk-total'])-1?'{"complete":true}':'{}');},async url=>assert.deepEqual(await request(url,args,''),{complete:true}));
  assert(chunks.length>2);assert.deepEqual(JSON.parse(Buffer.concat(chunks)),{object:0,method:0,args});
  headers.forEach((h,i)=>{assert.equal(h['x-wails-chunk-index'],String(i));assert.equal(h['x-wails-chunk-total'],String(chunks.length));assert.equal(h['x-wails-chunk-id'],headers[0]['x-wails-chunk-id']);assert.equal(h['x-wails-window-name'],undefined);assert(chunks[i].length<=512*1024);});
});
test('actual HTTP worker preserves typed backend error classes, messages and complete causes',async()=>{
  for(const [kind,Type] of [['ReferenceError',ReferenceError],['TypeError',TypeError],['RuntimeError',RuntimeError],['Other',Error]])
    await server((_req,res)=>{res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({kind,message:'한글 backend failure',cause:{detail:'opaque',code:123}}));},async url=>assert.rejects(request(url),error=>error instanceof Type&&error.message==='한글 backend failure'&&error.cause.detail==='opaque'&&error.cause.code===123));
});
test('actual HTTP worker preserves non-JSON values and HTTP/chunk failures',async()=>{
  await server((_req,res)=>{res.end('complete plain 한글');},async url=>assert.equal(await request(url),'complete plain 한글'));
  await server((_req,res)=>{res.writeHead(500);res.end('complete failure');},async url=>assert.rejects(request(url),error=>error.message==='complete failure'));
  let count=0;await server((_req,res)=>{count++;res.writeHead(400);res.end('chunk refused');},async url=>assert.rejects(request(url,{x:'😀'.repeat(600000)}),error=>error.message==='chunk refused'));assert.equal(count,1);
});
test('actual HTTP worker retains BOM/replacement/chunked decode and parse failure semantics',async()=>{
  const malformed=Buffer.concat([Buffer.from([239,187,191]),Buffer.from('{"text":"한글😀'),Buffer.from([255]),Buffer.from('"}')]);
  await server((_req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});for(let i=0;i<malformed.length;i++)res.write(malformed.subarray(i,i+1));res.end();},async url=>assert.deepEqual(await request(url),await new Response(malformed).json()));
  await server((_req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.end('{broken');},async url=>assert.rejects(request(url),SyntaxError));
});
test('actual HTTP worker closes on fetch failure',async()=>{
  // A malformed URL fails deterministically before network access.
  await assert.rejects(request('not a URL'),TypeError);
});
test('construction, request clone, transport, protocol and reply clone failures settle and terminate once',async()=>{
  await assert.rejects(callWailsOwnedHTTP({},()=>{throw new Error('constructor');}),/constructor/);
  for(const mode of ['post','protocol','transport','messageerror']){let w;class Fake{constructor(){this.count=0;}terminate(){this.count++;}postMessage(){queueMicrotask(()=>{if(mode==='protocol')this.onmessage({data:{bad:true}});else if(mode==='transport')this.onerror({preventDefault(){}});else if(mode==='messageerror')this.onmessageerror({});});if(mode==='post')throw Error('post');}}
    await assert.rejects(callWailsOwnedHTTP({},()=>w=new Fake()));assert.equal(w.count,1);
  }
});
test('strict build integration preserves the entire upstream default path and requires emitted worker',async()=>{
  const source=await readFile(new URL('../apps/engine-native/cmd/archscope-app/frontend/node_modules/@wailsio/runtime/dist/runtime.js',import.meta.url),'utf8');
  const patched=patchOwnedHTTP(source);assert(patched.includes(route+anchor));assert(patched.indexOf(route)>patched.indexOf('if (customTransport)'));
  assert.equal(patched.slice(patched.indexOf('\n')+1).replace(route,''),source);
  assert.throws(()=>patchOwnedHTTP(source+'\n'),/source changed/);
  const missing=ownedHTTPPlugin();assert.throws(()=>missing.generateBundle({},{}),/missing/);
  const plugin=ownedHTTPPlugin();assert.equal(plugin.transform(source,'/unrelated/runtime.js'),null);assert(plugin.transform(source,'/node_modules/@wailsio/runtime/dist/runtime.js'));assert.throws(()=>plugin.generateBundle({},{}),/missing/);assert.doesNotThrow(()=>plugin.generateBundle({},{worker:{fileName:'assets/httpResponse.worker-123.js'}}));
});

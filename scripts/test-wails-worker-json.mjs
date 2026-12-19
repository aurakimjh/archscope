import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {Worker as NodeWorker} from 'node:worker_threads';
import {readWailsWorkerJSON as consume,parseWailsJSONBytesInWorker,inlineJSONBytes,jsonWorkerProtocol} from '../apps/engine-native/cmd/archscope-app/frontend/wails-worker-json.mjs';
import {patchWailsJSONResponse,original,replacement,runtimeJSONImport,wailsJSONResponsePlugin} from '../apps/engine-native/cmd/archscope-app/frontend/wails-json-response.mjs';

const entry=new URL('../apps/engine-native/cmd/archscope-app/frontend/src/bridge/jsonResponse.worker.mjs',import.meta.url).href;
const active=new Set();
class BrowserWorkerAdapter {
  constructor(){
    this.terminations=0;active.add(this);
    this.worker=new NodeWorker(new URL('./fixtures/json-worker-node-bootstrap.mjs',import.meta.url),{workerData:{entry}});
    this.exited=new Promise(resolve=>this.worker.once('exit',()=>{active.delete(this);resolve();}));
    this.worker.on('message',data=>this.onmessage?.({data}));
    this.worker.on('error',()=>this.onerror?.({preventDefault(){}}));
    this.worker.on('messageerror',()=>this.onmessageerror?.({}));
  }
  postMessage(data,transfers){this.input=data;this.worker.postMessage(data,transfers);assert.equal(data.byteLength,0,'complete input ownership must transfer');}
  terminate(){this.terminations++;void this.worker.terminate();}
}
async function parse(response,forceWorker=false){let worker;try{const factory=()=>worker=new BrowserWorkerAdapter();return forceWorker?await parseWailsJSONBytesInWorker(await response.arrayBuffer(),factory):await consume(response,factory);}finally{if(worker){await worker.exited;assert.equal(worker.terminations,1);}assert.equal(active.size,0);}}

test('actual isolated worker preserves full large bodies, opaque fields, Unicode, numeric values and negative zero',async()=>{
  const raw='{"request":{"body":"'+ 'x'.repeat(900*1024)+'한글😀"},"response":{"body":"'+ 'y'.repeat(900*1024)+'"},"opaque":{"__proto__":{"kept":true},"n":-0,"wide":9007199254740993,"surrogate":"\\ud800","nul":"\\u0000"}}';
  const expected=await new Response(raw).json();
  assert.deepEqual(await parse(new Response(raw)),expected);
  assert(Object.is(expected.opaque.n,-0));
});

test('actual worker preserves standard BOM, replacement decoding and complete chunked byte streams',async()=>{
  const normal=new TextEncoder().encode('{"text":"한글é😀","n":-0}');
  const malformed=new Uint8Array([239,187,191,...new TextEncoder().encode('{"bad":"'),255,...new TextEncoder().encode('"}')]);
  for(const raw of [normal,malformed])for(const width of [1,2,7]){
    const response=new Response(new ReadableStream({start(c){for(let i=0;i<raw.length;i+=width)c.enqueue(raw.subarray(i,i+width));c.close();}}));
    assert.deepEqual(await parse(response,true),await new Response(raw).json());
  }
});

test('parse errors and empty bodies terminate their actual worker and retain the standard error class',async()=>{
  for(const raw of ['',null,'{"broken":','not-json']){
    let expected;try{await new Response(raw).json();}catch(error){expected=error;}
    assert(expected instanceof SyntaxError);
    await assert.rejects(parse(new Response(raw),true),error=>error instanceof SyntaxError&&error.message===expected.message);
  }
});

test('consumed, locked and failed streams do not construct a worker or hide input errors',async()=>{
  let factories=0;const factory=()=>{factories++;throw Error('must not create worker');};
  const consumed=new Response('{}');await consumed.text();await assert.rejects(consume(consumed,factory),TypeError);
  const locked=new Response('{}');const reader=locked.body.getReader();await assert.rejects(consume(locked,factory),TypeError);reader.releaseLock();
  const failure=Error('synthetic stream failure');
  await assert.rejects(consume(new Response(new ReadableStream({start(c){c.error(failure);}})),factory),error=>error===failure);
  assert.equal(factories,0);
});

test('worker startup, transport, protocol and clone failures clean up exactly once',async()=>{
  const startup=Error('synthetic worker construction failure');
  await assert.rejects(parseWailsJSONBytesInWorker(new ArrayBuffer(0),()=>{throw startup;}),error=>error===startup);
  for(const mode of ['post','protocol','error','clone','parse']){
    let terminations=0;
    const worker={terminate(){terminations++;},postMessage(){if(mode==='post')throw Error('synthetic post failure');queueMicrotask(()=>{
      if(mode==='protocol')this.onmessage({data:{ok:true}});
      if(mode==='error')this.onerror({preventDefault(){}});
      if(mode==='clone')this.onmessageerror({});
      if(mode==='parse')this.onmessage({data:{protocol:jsonWorkerProtocol,ok:false,name:'SyntaxError',message:'synthetic parse error'}});
    });}};
    await assert.rejects(parseWailsJSONBytesInWorker(new ArrayBuffer(0),()=>worker));assert.equal(terminations,1);
    assert.equal(worker.onmessage,null);assert.equal(worker.onerror,null);assert.equal(worker.onmessageerror,null);
  }
});

test('small status replies use the same complete JSON semantics without creating a worker',async()=>{
  let factories=0;const factory=()=>{factories++;throw Error('small reply must stay inline');};
  for(const raw of ['null','true','-0','{"text":"한글😀","opaque":{"n":-0,"escape":"\\ud800"}}',JSON.stringify({body:'x'.repeat(inlineJSONBytes-100)})])
    assert.deepEqual(await consume(new Response(raw),factory),await new Response(raw).json());
  await assert.rejects(consume(new Response('invalid'),factory),SyntaxError);
  assert.equal(factories,0);
});

test('the byte threshold changes parser ownership without limiting or changing the reply',async()=>{
  const raw='"'+'x'.repeat(inlineJSONBytes-2)+'"';let factories=0;
  assert.equal(await consume(new Response(raw),()=>{factories++;throw Error('exact-boundary reply stays inline');}),'x'.repeat(inlineJSONBytes-2));
  assert.equal(factories,0);
  for(const text of [raw+' ',JSON.stringify({body:'한'.repeat(22000)})]){
    let worker;
    try{const value=await consume(new Response(text),()=>{factories++;return worker=new BrowserWorkerAdapter();});assert.deepEqual(value,JSON.parse(text));}
    finally{await worker?.exited;assert.equal(worker?.terminations,1);assert.equal(active.size,0);}
  }
  assert.equal(factories,2);
});

test('pinned integration changes only successful JSON reads and requires a bundled worker',async()=>{
  const runtime=await readFile(new URL('../apps/engine-native/cmd/archscope-app/frontend/node_modules/@wailsio/runtime/dist/runtime.js',import.meta.url),'utf8');
  const patched=patchWailsJSONResponse(runtime);
  assert.equal(patched.replace(runtimeJSONImport,'').replace(replacement,original),runtime);
  assert(patched.includes('const json = await response.json();'));
  assert.throws(()=>patchWailsJSONResponse(runtime+'\n'),/source changed/);
  const plugin=wailsJSONResponsePlugin();assert.equal(plugin.transform(runtime,'/other/runtime.js'),null);
  assert.throws(()=>plugin.generateBundle({},{}),/not applied/);
  assert.equal(plugin.transform(runtime,'C:\\project\\node_modules\\@wailsio\\runtime\\dist\\runtime.js').code,patched);
  assert.throws(()=>plugin.generateBundle({},{}),/not emitted/);
  assert.doesNotThrow(()=>plugin.generateBundle({},{worker:{fileName:'assets/jsonResponse.worker-test.js'}}));
});

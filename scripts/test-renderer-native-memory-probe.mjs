import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connectNativeMemoryProbe,summarizeNativeProfile} from './lib/renderer-native-memory-probe.mjs';
const profile={samples:[{size:1471000,total:1471000,stack:['PRIVATE-0x123-module.dll!function']}],modules:[{name:'PRIVATE/path.dll',baseAddress:'0x123',uuid:'PRIVATE',size:2000000}]};

test('native sample projection publishes counters only and never claims complete allocator coverage',()=>{
 const s=summarizeNativeProfile(profile);assert.equal(s.availability,'SAMPLES_AVAILABLE');assert.equal(s.largestAllocationBytes,1471000);
 assert.equal(s.targetBufferCoverage,'UNKNOWN');assert(!JSON.stringify(s).includes('PRIVATE'));assert(!JSON.stringify(s).includes('0x123'));assert.equal(s.forcedGC,false);
});
test('missing, empty, invalid or stackless native samples remain unknown, never zero allocation evidence',()=>{
 for(const p of [null,{}, {samples:[],modules:[]},{samples:[{size:1,total:1,stack:[]}],modules:[]},{samples:[{size:NaN,total:1,stack:['x']}],modules:[]}])assert.equal(summarizeNativeProfile(p).availability,'UNKNOWN');
});
test('only fixed native start/read/stop are sent and sampling stops exactly once',async()=>{
 class Socket {
  static sent=[];listeners=new Map();
  constructor(){queueMicrotask(()=>this.emit('open',{}));}
  addEventListener(name,cb){const a=this.listeners.get(name)??[];a.push(cb);this.listeners.set(name,a);}
  emit(name,value){for(const cb of this.listeners.get(name)??[])cb(value);}
  send(raw){const m=JSON.parse(raw);Socket.sent.push(m);queueMicrotask(()=>this.emit('message',{data:JSON.stringify({id:m.id,result:m.method==='Memory.getSamplingProfile'?{profile}:{}})}));}
  close(){this.emit('close',{});}
 }
 const p=await connectNativeMemoryProbe('ws://127.0.0.1:12345/devtools/page/owned',{WebSocketImpl:Socket});
 assert(!('call' in p));await assert.rejects(p.read());await p.start();assert.deepEqual(await p.read(),profile);await p.close();await p.close();
 assert.deepEqual(Socket.sent.map(s=>s.method),['Memory.startSampling','Memory.getSamplingProfile','Memory.stopSampling']);
 assert.deepEqual(Socket.sent[0].params,{samplingInterval:131072,suppressRandomness:false});
});
test('remote/browser/credentialled endpoints are refused before any connection',async()=>{
 for(const url of ['ws://example.test:12345/devtools/page/x','ws://127.0.0.1:12345/devtools/browser/x','ws://user:pass@127.0.0.1:12345/devtools/page/x'])await assert.rejects(connectNativeMemoryProbe(url));
});

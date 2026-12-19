// Separate opt-in native allocation sampling. No GC, pressure or evaluation.
import assert from 'node:assert/strict';
export const nativeSamplingIntervalBytes = 131072;
const methods = new Set(['Memory.startSampling','Memory.getSamplingProfile','Memory.stopSampling']);

export function summarizeNativeProfile(profile) {
  const base={scope:'Sampled native allocations since start in one owned renderer; not complete allocator coverage or acceptance',forcedGC:false,samplingIntervalBytes:nativeSamplingIntervalBytes,suppressRandomness:false};
  const samples=profile?.samples;
  if(!Array.isArray(samples)||!samples.length||!Array.isArray(profile.modules)||samples.some(s=>!Number.isSafeInteger(s.size)||s.size<=0||!Number.isFinite(s.total)||s.total>Number.MAX_SAFE_INTEGER||s.total<0||!Array.isArray(s.stack)||s.stack.some(f=>typeof f!=='string')))
    return {...base,availability:'UNKNOWN',sampleCount:null,largestAllocationBytes:null};
  return {...base,availability:samples.some(s=>s.stack.length)?'SAMPLES_AVAILABLE':'UNKNOWN',sampleCount:samples.length,
    moduleCount:profile.modules.length,largestAllocationBytes:samples.reduce((largest,s)=>Math.max(largest,s.size),0),
    attributedSampleBytes:samples.reduce((sum,s)=>sum+s.total,0),samplesWithStack:samples.filter(s=>s.stack.length).length,
    targetBufferCoverage:'UNKNOWN',symbolization:'Not established; raw stacks/modules remain private'};
}

export async function connectNativeMemoryProbe(url,{WebSocketImpl=globalThis.WebSocket,timeoutMs=15000}={}) {
  const endpoint=new URL(url);
  assert.equal(endpoint.protocol,'ws:');assert.equal(endpoint.hostname,'127.0.0.1');
  assert(endpoint.port&&!endpoint.username&&!endpoint.password&&!endpoint.search&&!endpoint.hash);
  assert(endpoint.pathname.startsWith('/devtools/page/'));
  const socket=new WebSocketImpl(endpoint.href),pending=new Map();let sequence=0,closed=false,started=false,stopping=false;
  const fail=()=>{closed=true;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Native sample connection closed'));}pending.clear();};
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.close();reject(Error('Native sample open timeout'));},timeoutMs);
    socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
    socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Native sample open failed'));},{once:true});});
  socket.addEventListener('close',fail);socket.addEventListener('error',fail);
  socket.addEventListener('message',event=>{
    if(typeof event.data!=='string'||Buffer.byteLength(event.data)>8*1024*1024){fail();socket.close();return;}
    let message;try{message=JSON.parse(event.data);}catch{fail();socket.close();return;}
    const p=pending.get(message.id);if(!p)return;pending.delete(message.id);clearTimeout(p.timer);
    message.error?p.reject(Object.assign(Error('Native sample method unavailable'),{code:message.error.code})):p.resolve(message.result);
  });
  const rpc=(method,params={})=>new Promise((resolve,reject)=>{
    assert(methods.has(method)&&!closed);const id=++sequence;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('Native sample request timeout'));},timeoutMs);
    pending.set(id,{resolve,reject,timer});
    try{socket.send(JSON.stringify({id,method,params}));}catch{clearTimeout(timer);pending.delete(id);reject(Error('Native sample send failed'));}
  });
  return {
    async start(){assert(!started&&!stopping);await rpc('Memory.startSampling',{samplingInterval:nativeSamplingIntervalBytes,suppressRandomness:false});started=true;},
    async read(){assert(started&&!stopping);const result=await rpc('Memory.getSamplingProfile');return result?.profile??null;},
    async close(){if(closed)return;try{if(started&&!stopping){stopping=true;await rpc('Memory.stopSampling');}}finally{fail();socket.close();}},
  };
}

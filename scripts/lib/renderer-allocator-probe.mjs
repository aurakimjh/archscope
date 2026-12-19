// Owned diagnostic browser only. Allocator counters, not memory bytes/stacks.
import assert from 'node:assert/strict';
import {memoryProbeMethods} from './renderer-memory-probe.mjs';

export const allocatorTraceConfig = Object.freeze({
  transferMode:'ReportEvents',
  traceConfig:Object.freeze({recordMode:'recordUntilFull',traceBufferSizeInKb:16384,
    enableSampling:false,enableSystrace:false,
    includedCategories:Object.freeze(['disabled-by-default-memory-infra']),excludedCategories:Object.freeze(['*']),
    memoryDumpConfig:Object.freeze({triggers:Object.freeze([])})}),
});
const guid = value => {
  if(typeof value!=='string' || !/^(?:0x)?[a-f0-9]+$/i.test(value))return null;
  return BigInt('0x'+value.replace(/^0x/i,'')).toString(16);
};
const scalar = attribute => {
  if(attribute?.type!=='scalar'||attribute.units!=='bytes')return null;
  const value=attribute.value;
  if(typeof value==='number')return Number.isSafeInteger(value)&&value>=0?value:null;
  if(typeof value!=='string'||! /^(?:0x)?[a-f0-9]+$/i.test(value))return null;
  const bytes=BigInt('0x'+value.replace(/^0x/i,''));
  return bytes<=BigInt(Number.MAX_SAFE_INTEGER)?Number(bytes):null;
};
export function summarizeAllocatorDumps(events,requests,rendererPID,{dataLossOccurred=null}={}){
  const samples=requests.map(request=>{
    const requestGUID=guid(request.dumpGuid);
    const matches=requestGUID===null?[]:events.filter(event=>event.pid===rendererPID&&event.ph==='v'&&
      String(event.cat??'').includes('memory-infra')&&
      guid(event.id??event.id2?.global??event.id2?.local)===requestGUID);
    const metrics={};let allocatorNodes=0;
    for(const event of matches)for(const [path,node] of Object.entries(event.args?.dumps?.allocators??{})){
      allocatorNodes++;
      const clean=path.replace(/0x[a-f0-9]+/gi,'<address>');
      for(const [name,attribute] of Object.entries(node.attrs??{})){
        const bytes=scalar(attribute);if(bytes===null)continue;
        const key=clean+'/'+name;metrics[key]=(metrics[key]??0)+bytes;
      }
    }
    return {label:request.label,requestSucceeded:request.success===true,
      matchingRendererEvents:matches.length,allocatorNodes,metrics};
  });
  const comparable=samples.length===2&&samples.every(s=>s.requestSucceeded&&Object.keys(s.metrics).length>0);
  const changes=comparable?Object.keys(samples[0].metrics).filter(key=>Object.hasOwn(samples[1].metrics,key))
    .map(path=>({path,beforeBytes:samples[0].metrics[path],afterBytes:samples[1].metrics[path],
      deltaBytes:samples[1].metrics[path]-samples[0].metrics[path]}))
    .sort((a,b)=>Math.abs(b.deltaBytes)-Math.abs(a.deltaBytes)):[];
  return {scope:'Owned renderer allocator counters; overlapping hierarchy nodes are not additive; not allocation stacks or acceptance',
    forcedGC:false,systemTracing:false,traceBufferKiB:16384,dataLossOccurred,
    coverage:comparable?'COUNTERS_AVAILABLE':'UNKNOWN',samples,changes};
}

export async function connectAllocatorMemoryProbe(url,rendererPID,{WebSocketImpl=globalThis.WebSocket,timeoutMs=15000}={}){
  const endpoint=new URL(url);assert.equal(endpoint.protocol,'ws:');assert.equal(endpoint.hostname,'127.0.0.1');
  assert(endpoint.port&&!endpoint.username&&!endpoint.password&&!endpoint.search&&!endpoint.hash);
  assert(endpoint.pathname.startsWith('/devtools/page/'));
  assert(Number.isSafeInteger(rendererPID)&&rendererPID>0);
  const socket=new WebSocketImpl(endpoint.href),pending=new Map(),events=[],requests=[];
  let sequence=0,closed=false,started=false,ending=false,traceBytes=0,resolveComplete,rejectComplete;
  let completeResult=null;
  const completed=new Promise((resolve,reject)=>{resolveComplete=resolve;rejectComplete=reject;});
  // Always handle rejection even if opening/starting fails before stopTrace.
  completed.catch(()=>{});
  const fail=()=>{closed=true;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Allocator probe connection closed'));}pending.clear();rejectComplete(Error('Allocator trace did not complete'));};
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.close();reject(Error('Allocator probe open timeout'));},timeoutMs);
    socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
    socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Allocator probe open failed'));},{once:true});});
  socket.addEventListener('close',fail);socket.addEventListener('error',fail);
  socket.addEventListener('message',event=>{
    if(typeof event.data!=='string'||Buffer.byteLength(event.data)>32*1024*1024){fail();socket.close();return;}
    let message;try{message=JSON.parse(event.data);}catch{fail();socket.close();return;}
    if(message.method==='Tracing.dataCollected'){
      traceBytes+=Buffer.byteLength(event.data);
      if(traceBytes>32*1024*1024){fail();socket.close();return;}
      for(const value of message.params?.value??[])if(value.pid===rendererPID&&value.ph==='v'&&String(value.cat??'').includes('memory-infra'))events.push(value);
      return;
    }
    if(message.method==='Tracing.tracingComplete'){completeResult=message.params??{};resolveComplete();return;}
    const p=pending.get(message.id);if(!p)return;pending.delete(message.id);clearTimeout(p.timer);
    message.error?p.reject(Object.assign(Error('Allocator probe method failed'),{code:message.error.code})):p.resolve(message.result);
  });
  const rpc=(method,params={})=>new Promise((resolve,reject)=>{
    assert(!closed);const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Allocator probe request timeout: '+method));},timeoutMs);
    pending.set(id,{resolve,reject,timer});
    try{socket.send(JSON.stringify({id,method,params}));}
    catch{clearTimeout(timer);pending.delete(id);reject(Error('Allocator probe send failed'));}
  });
  const call=method=>{assert(memoryProbeMethods.includes(method),'non-numeric public method refused');return rpc(method);};
  call.startTrace=async()=>{assert(!started&&!ending);await rpc('Tracing.start',allocatorTraceConfig);started=true;};
  call.requestDump=async label=>{
    assert(started&&!ending&&/^[a-z0-9-]{1,64}$/.test(label));
    const result=await rpc('Tracing.requestMemoryDump',{deterministic:false,levelOfDetail:'detailed'});
    requests.push({label,success:result.success===true,dumpGuid:result.dumpGuid});
  };
  call.stopTrace=async()=>{
    if(!started)return null;
    if(!ending){ending=true;await rpc('Tracing.end');}
    let timer;try{await Promise.race([completed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Allocator trace completion timeout')),timeoutMs);})]);}
    finally{clearTimeout(timer);}
    return summarizeAllocatorDumps(events,requests,rendererPID,{dataLossOccurred:typeof completeResult?.dataLossOccurred==='boolean'?completeResult.dataLossOccurred:null});
  };
  call.close=async()=>{try{if(started&&!closed)await call.stopTrace();}finally{fail();socket.close();}};
  return call;
}

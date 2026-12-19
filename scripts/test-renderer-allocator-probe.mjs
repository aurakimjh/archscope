import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connectAllocatorMemoryProbe,summarizeAllocatorDumps} from './lib/renderer-allocator-probe.mjs';

const dump=(pid,id,value)=>({pid,id,ph:'v',cat:'disabled-by-default-memory-infra',args:{dumps:{allocators:{
  'v8/isolate_0xABC/heap_spaces/old_space':{attrs:{size:{type:'scalar',units:'bytes',value},
    ignored:{type:'string',units:'bytes',value:'PRIVATE'}}},
}}}});
test('allocator summaries match exact renderer and GUID; scalar bytes are hex and hierarchy names lose addresses',()=>{
  const report=summarizeAllocatorDumps([dump(42,'0x1','1000'),dump(42,'0x2','2000'),dump(43,'0x2','ffff')],
    [{label:'before',success:true,dumpGuid:'0001'},{label:'after',success:true,dumpGuid:'0002'}],42);
  assert.equal(report.coverage,'COUNTERS_AVAILABLE');
  assert.deepEqual(report.changes,[{path:'v8/isolate_<address>/heap_spaces/old_space/size',beforeBytes:4096,afterBytes:8192,deltaBytes:4096}]);
  assert(!JSON.stringify(report).includes('PRIVATE'));assert(!JSON.stringify(report).includes('ABC'));
  assert.equal(report.forcedGC,false);
});
test('missing, invalid and refused memory dumps remain unknown instead of zero-allocation evidence',()=>{
  for(const requests of [[],[{label:'before',success:false,dumpGuid:'1'},{label:'after',success:true,dumpGuid:'2'}],
    [{label:'before',success:true},{label:'after',success:true}]]){
    const report=summarizeAllocatorDumps([dump(42,undefined,'1000')],requests,42);
    assert.equal(report.coverage,'UNKNOWN');assert.equal(report.changes.length,0);
  }
});
test('repeated chunks for one process dump cannot double its scalar allocation',()=>{
  const first=dump(42,'1','1000'),second=dump(42,'2','2000');
  const report=summarizeAllocatorDumps([first,first,second,second],[{label:'before',success:true,dumpGuid:'1'},{label:'after',success:true,dumpGuid:'2'}],42);
  assert.equal(report.changes[0].deltaBytes,4096);assert.equal(report.samples[0].duplicateScalars,1);
});
test('clock brackets correlate snapshots even when exported IDs are remapped; absent markers never fall back to a wrong GUID',()=>{
  const events=[{...dump(42,'0x0','1000'),ts:15},{...dump(42,'0x1','2000'),ts:35}];
  const requests=[{label:'before',success:true,dumpGuid:'0x1',beginMarker:'a',endMarker:'b'},
    {label:'after',success:true,dumpGuid:'0x2',beginMarker:'c',endMarker:'d'}];
  const report=summarizeAllocatorDumps(events,requests,42,{clockMarkers:[{id:'a',ts:10},{id:'b',ts:20},{id:'c',ts:30},{id:'d',ts:40}]});
  assert.equal(report.coverage,'COUNTERS_AVAILABLE');assert.equal(report.changes[0].deltaBytes,4096);
  assert(report.samples.every(sample=>sample.correlation==='clock-bracket'&&sample.bracketValid));
  assert.equal(summarizeAllocatorDumps(events,requests,42).coverage,'UNKNOWN');
});
test('transport exposes only numeric reads and fixed bounded allocator tracing, never GC/evaluation/heap snapshots',async()=>{
  class Socket{
    static sent=[];listeners=new Map();count=0;clock=0;marks=[];dumps=[];
    constructor(){queueMicrotask(()=>this.emit('open',{}));}
    addEventListener(name,fn){const list=this.listeners.get(name)??[];list.push(fn);this.listeners.set(name,list);}
    emit(name,data){for(const fn of this.listeners.get(name)??[])fn(data);}
    message(value){this.emit('message',{data:JSON.stringify(value)});}
    send(raw){const request=JSON.parse(raw);Socket.sent.push(request);
      queueMicrotask(()=>{
        const result=request.method==='Tracing.requestMemoryDump'?{success:true,dumpGuid:String(++this.count)}:{};
        if(request.method==='Tracing.recordClockSyncMarker')this.marks.push({name:'clock_sync',cat:'__metadata',args:{sync_id:request.params.syncId},ts:this.clock++});
        if(request.method==='Tracing.requestMemoryDump')this.dumps.push({...dump(42,String(this.count-1),this.count===1?'1000':'2000'),ts:this.clock++});
        this.message({id:request.id,result});
        if(request.method==='Tracing.end'){
          this.message({method:'Tracing.dataCollected',params:{value:[...this.marks,...this.dumps,dump(43,'2','ffff')]}});
          this.message({method:'Tracing.tracingComplete',params:{dataLossOccurred:false}});
        }
      });
    }
    close(){this.emit('close',{});}
  }
  const call=await connectAllocatorMemoryProbe('ws://127.0.0.1:12345/devtools/page/owned',42,{WebSocketImpl:Socket});
  try{
    assert.throws(()=>call('Runtime.evaluate'));assert.throws(()=>call('HeapProfiler.collectGarbage'));
    await call('Runtime.getHeapUsage');await call.startTrace();await call.requestDump('before');await call.requestDump('after');
    const report=await call.stopTrace();assert.equal(report.coverage,'COUNTERS_AVAILABLE');
    const start=Socket.sent.find(r=>r.method==='Tracing.start').params;
    assert.equal(start.traceConfig.traceBufferSizeInKb,16384);assert.equal(start.traceConfig.enableSystrace,false);
    assert.deepEqual(start.traceConfig.includedCategories,['disabled-by-default-memory-infra','__metadata']);
    assert(Socket.sent.filter(r=>r.method==='Tracing.requestMemoryDump').every(r=>r.params.deterministic===false));
    assert.equal(Socket.sent.filter(r=>r.method==='Tracing.end').length,1);
  }finally{await call.close();}
  assert.equal(Socket.sent.filter(r=>r.method==='Tracing.end').length,1);
});

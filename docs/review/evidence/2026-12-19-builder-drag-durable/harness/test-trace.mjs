import assert from 'node:assert/strict';
import {appendTrace} from './t613DurableTrace.ts';
const initial=appendTrace(null,'run-1',{kind:'capture:dragstart',trusted:true});
assert.equal(initial.runs[0].counts['capture:dragstart'],1);
let text=JSON.stringify(initial);
for(let i=0;i<100;i++)text=JSON.stringify(appendTrace(text,'run-1',{kind:'capture:dragover',trusted:true}));
let result=appendTrace(text,'run-1',{kind:'capture:drop',payloadCodeUnits:4,payloadUTF8Bytes:8});
assert.equal(result.runs[0].counts['capture:dragover'],100);
assert.equal(result.runs[0].records.length,2);
assert.equal(result.runs[0].records[0].kind,'capture:dragstart');
result=appendTrace(JSON.stringify(result),'run-1',{kind:'draft',bodyMatchesFixture:true,fixtureIndex:0});
const restarted=appendTrace(JSON.stringify(result),'run-2',{kind:'ready'});
assert.deepEqual(restarted.runs[0],result.runs[0]);
assert.equal(restarted.runs[0].counts['capture:drop'],1);
assert.equal(restarted.runs[0].records.at(-1).bodyMatchesFixture,true);
let bounded=JSON.stringify(restarted);
for(let i=0;i<80;i++)bounded=JSON.stringify(appendTrace(bounded,'run-2',{kind:'load-done',rowId:String(i)}));
assert.equal(JSON.parse(bounded).runs[1].records.length,64);
for(let i=3;i<9;i++)bounded=JSON.stringify(appendTrace(bounded,'run-'+i,{kind:'ready'}));
assert.deepEqual(JSON.parse(bounded).runs.map(run=>run.id),['run-5','run-6','run-7','run-8']);
for(const broken of ['{','null','{"schemaVersion":2,"runs":[]}','{"schemaVersion":1,"runs":[null,{"id":"bad"}]}']){
 assert.equal(appendTrace(broken,'repaired',{kind:'ready'}).runs[0].id,'repaired');
}
assert.equal(initial.runs[0].counts['capture:dragover'],undefined,'serialization must not mutate an already published snapshot');
console.log('Durable trace: restart preservation, dragover counters, critical records, bounded history and malformed storage PASS');

// Isolated synthetic allocation attribution. Forced GC is deliberately confined
// to this Node process; these numbers are not native memory acceptance.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [moduleFile,projectionFile,out,ownership="copy"]=process.argv.slice(2);
assert(["copy","transfer"].includes(ownership),'optional ownership must be copy or transfer');
assert.equal(typeof global.gc,'function','run with --expose-gc');
const workspace=await import(pathToFileURL(path.resolve(moduleFile)).href);
const source=await readFile(projectionFile,'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const samples=[];
for(let iteration=0;iteration<30;iteration++){
 workspace.clearWorkspaceResults();
 const result=JSON.parse(source);
 assert.equal(result.type,'http_capture');assert(Array.isArray(result.tables.transactions));
 const fingerprint=result.metadata.workspace_transaction_rows_fingerprint;assert.match(fingerprint,/^v1:[a-f0-9]{64}$/);
 global.gc();await new Promise(r=>setImmediate(r));global.gc();
 const before=process.memoryUsage().heapUsed,begin=performance.now();
 const entry=workspace.addWorkspaceResult({result,httpTransactionRowsFingerprint:fingerprint,...(ownership==="transfer"?{httpTransactionRowsOwnership:"transfer"}:{})});
 const elapsedMs=performance.now()-begin,allocatedBytes=process.memoryUsage().heapUsed-before;
 assert.deepEqual(entry.result,result);assert.equal(Object.isFrozen(result.tables.transactions),ownership==="transfer");
 assert.equal(entry.result.tables.transactions===result.tables.transactions,ownership==="transfer");
 assert(Object.isFrozen(entry.result.tables.transactions));
 samples.push({iteration,allocatedBytes,elapsedMs});
}
workspace.clearWorkspaceResults();
const median=values=>{const sorted=values.toSorted((a,b)=>a-b);return (sorted[14]+sorted[15])/2;};
const report={schemaVersion:1,scope:'isolated Node synthetic snapshot allocation; not native leak/acceptance',ownership,node:process.version,forcedGC:true,nativeAcceptance:false,projectionSha256:sha(source),moduleSha256:sha(await readFile(moduleFile)),samples,medianAllocatedBytes:median(samples.map(s=>s.allocatedBytes)),medianElapsedMs:median(samples.map(s=>s.elapsedMs))};
await writeFile(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({allocatedKiB:report.medianAllocatedBytes/1024,elapsedMs:report.medianElapsedMs}));

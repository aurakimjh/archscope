// Run in an ordinary interactive Windows PowerShell, not a managed sandbox.
// All child verifiers use synthetic traffic/owned instances. The only system
// proxy/CA step requires an explicit switch and its own interactive consent.
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { windowsOperatorPlan } from './lib/windows-operator-plan.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {values}=parseArgs({options:{
  x64:{type:'string'},x86:{type:'string'},'ui-x64':{type:'string'},'ui-x86':{type:'string'},out:{type:'string'},
  'include-proxy':{type:'boolean'},'include-memory':{type:'boolean'},'plan-only':{type:'boolean'},
},strict:true});
if (!values.x64||!values.x86||!values.out) throw Error('Required: --x64 EXE --x86 EXE --out NEW_DIRECTORY; optionally --ui-x64 EXE --ui-x86 EXE --include-proxy --include-memory --plan-only');
const resolved={x64:path.resolve(values.x64),x86:path.resolve(values.x86),uiX64:values['ui-x64']&&path.resolve(values['ui-x64']),uiX86:values['ui-x86']&&path.resolve(values['ui-x86']),out:path.resolve(values.out),fixture:path.join(root,'docs/review/evidence/2026-11-16-windows-additional/memory-seed.httpsession'),includeProxy:values['include-proxy'],includeMemory:values['include-memory']};
const plan=windowsOperatorPlan(resolved);
if (values['plan-only']) {console.log(JSON.stringify(plan,null,2));process.exit(0);}
if (process.platform!=='win32'||!process.stdin.isTTY) throw Error('Use an ordinary interactive Windows PowerShell.');
const binaries={};
for (const [name,machine] of [['x64',0x8664],['x86',0x14c],['uiX64',0x8664],['uiX86',0x14c]]) {
  if (!resolved[name]) continue;
  const bytes=await readFile(resolved[name]);
  if (bytes.length<64||bytes.subarray(0,2).toString()!=='MZ') throw Error(`Not a Windows executable: ${name}`);
  const offset=bytes.readUInt32LE(0x3c);
  if (offset+6>bytes.length||bytes.readUInt32LE(offset)!==0x4550||bytes.readUInt16LE(offset+4)!==machine) throw Error(`Incorrect executable architecture: ${name}`);
  binaries[name]={sha256:createHash('sha256').update(bytes).digest('hex'),machine:'0x'+machine.toString(16)};
}
await mkdir(path.dirname(resolved.out),{recursive:true});
await mkdir(resolved.out,{recursive:false});
const report={schemaVersion:1,scope:'Operator-assisted selected Windows automated verification; not full physical acceptance',binaries,startedAt:new Date().toISOString(),steps:[],notRun:plan.notRun,completed:false};
const summary=path.join(resolved.out,'operator-summary.json');
const save=()=>writeFile(summary,JSON.stringify(report,null,2));
await save();
for (const step of plan.steps) {
  console.log(`\n=== ${step.id} ===`);
  if (step.id==='chrome-system-proxy') console.log('Close other active capture sessions first. Follow the owned verifier CA consent/installation and Chrome URL prompts. Never install a purchased certificate or change system policy manually.');
  if (step.id.startsWith('import-body-rich-')) console.log('36 cycles (about 15 minutes). After result.json is written and the final result printed, inspect and close ONLY this test ArchScope window to allow the next step.');
  const startedAt=new Date().toISOString();
  const result=await new Promise(resolve=>{
    const child=spawn(process.execPath,[path.join(root,step.script),...step.args],{cwd:root,stdio:'inherit',windowsHide:false});
    child.once('error',()=>resolve({exitCode:null,signal:null,launchFailed:true}));
    child.once('exit',(exitCode,signal)=>resolve({exitCode,signal,launchFailed:false}));
  });
  report.steps.push({id:step.id,startedAt,finishedAt:new Date().toISOString(),...result,executionStatus:result.exitCode===0?'EXIT_0_REVIEW_RECEIPT':'NONZERO_REVIEW_RECEIPT'});
  await save();
  // A failed proxy verifier may require operator cleanup. Do not continue
  // opening further workspaces until the operator has checked its receipt.
  if (step.id==='chrome-system-proxy'&&result.exitCode!==0) {
    report.notRun.push(...plan.steps.slice(plan.steps.indexOf(step)+1).map(item=>item.id));
    report.stopReason='inspect_proxy_verifier_cleanup_before_continuing';
    break;
  }
}
report.completed=report.steps.length===plan.steps.length;
report.finishedAt=new Date().toISOString();await save();
console.log(`\nSummary: ${summary}\nReview individual receipts; exit 0 is not a full acceptance verdict.`);
if (!report.completed||report.steps.some(step=>step.exitCode!==0)) process.exitCode=1;

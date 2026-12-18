import test from 'node:test';
import assert from 'node:assert/strict';
import {windowsOperatorPlan} from './lib/windows-operator-plan.mjs';

const base={x64:'x64.exe',x86:'x86.exe',out:'fixture-out',fixture:'seed.httpsession'};
test('operator plan never enables proxy changes or lengthy memory screens without explicit opt-in',()=>{
  const plan=windowsOperatorPlan(base);
  assert.deepEqual(plan.steps.map(s=>s.id),['standalone-amd64','standalone-386']);
  assert(plan.notRun.includes('chrome-system-proxy'));assert(plan.notRun.includes('import-body-rich-386'));
});
test('operator plan keeps body-required and metadata-only distinct and preserves full memory protocol',()=>{
  const plan=windowsOperatorPlan({...base,uiX64:'ui64.exe',uiX86:'ui86.exe',includeProxy:true,includeMemory:true});
  assert.equal(plan.steps.length,9);assert.equal(plan.steps.filter(s=>s.id==='chrome-system-proxy').length,1);
  assert(plan.steps.find(s=>s.id==='desktop-metadata-386').args.includes('--metadata-only'));
  assert(!plan.steps.find(s=>s.id==='desktop-bodies-386').args.includes('--metadata-only'));
  for(const s of plan.steps.filter(s=>s.id.startsWith('import-body-rich-')))assert.deepEqual(s.args.slice(-4),['--saturate-history','true','--scenario','body-rich']);
  assert(plan.notRun.includes('official-signed-installer-upgrade'));
});

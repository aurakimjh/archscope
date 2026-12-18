import test from 'node:test';
import assert from 'node:assert/strict';
import { probeWindowsMemorySampler } from './lib/windows-memory-preflight.mjs';

test('native memory preflight requires an explicit success from Win32_Process', () => {
  const result=probeWindowsMemorySampler((program,args,options)=>{
    assert.equal(program,'powershell.exe');assert(args.at(-1).includes('Get-CimInstance Win32_Process'));
    assert.equal(options.timeout,15000);return 'READY\r\n';
  });
  assert.deepEqual(result,{ready:true,reason:'ready'});
  assert.equal(probeWindowsMemorySampler(()=> '').ready,false);
});
test('native sampler denial is a blocked workload, not a substituted sample or a qualified run', () => {
  const result=probeWindowsMemorySampler(()=> { throw Error('private diagnostic'); });
  assert.deepEqual(result,{ready:false,reason:'native_process_snapshot_unavailable'});
  assert.equal(JSON.stringify(result).includes('private diagnostic'),false);
});

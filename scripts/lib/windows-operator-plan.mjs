import path from 'node:path';

// Each entry is a discrete scoped test, not a claim of full Windows acceptance.
export function windowsOperatorPlan({ x64, x86, uiX64, uiX86, out, fixture, includeProxy, includeMemory }) {
  const steps = [];
  const run = (id, script, args) => steps.push({ id, script, args });
  for (const [arch, exe, ui] of [['amd64',x64,uiX64],['386',x86,uiX86]]) {
    run(`standalone-${arch}`,'scripts/verify-http-standalone.mjs',['--exe',exe,'--out',path.join(out,`standalone-${arch}`)]);
    if (ui) {
      run(`desktop-metadata-${arch}`,'scripts/verify-http-desktop.mjs',['--exe',ui,'--out',path.join(out,`desktop-metadata-${arch}`),'--metadata-only']);
      run(`desktop-bodies-${arch}`,'scripts/verify-http-desktop.mjs',['--exe',ui,'--out',path.join(out,`desktop-bodies-${arch}`)]);
    }
  }
  if (includeProxy) run('chrome-system-proxy','scripts/verify-windows-system-proxy.mjs',['--exe',x64,'--out',path.join(out,'chrome-system-proxy')]);
  if (includeMemory) for (const [arch,exe] of [['amd64',x64],['386',x86]]) {
    run(`import-body-rich-${arch}`,'scripts/verify-windows-import-memory.mjs',['--exe',exe,'--out',path.join(out,`import-body-rich-${arch}`),'--fixture',fixture,'--saturate-history','true','--scenario','body-rich']);
  }
  const notRun = [];
  if (!uiX64) notRun.push('desktop-metadata-amd64','desktop-bodies-amd64');
  if (!uiX86) notRun.push('desktop-metadata-386','desktop-bodies-386');
  if (!includeProxy) notRun.push('chrome-system-proxy');
  if (!includeMemory) notRun.push('import-body-rich-amd64','import-body-rich-386');
  notRun.push('physical-DPI-IME-keyboard-drag','reference-Office-and-vendor-client','isolated-WinDivert-driver','official-signed-installer-upgrade','isolated-disk-power-fault','independent-review');
  return { steps, notRun };
}

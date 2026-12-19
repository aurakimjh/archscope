import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const digest='2d62e54fdc5e44efaba0699176ac04346613bd0e59e286a081013236cc54e17d';
const helper=fileURLToPath(new URL('./src/bridge/runtimeOwnedHTTP.ts',import.meta.url)).replaceAll('\\','/');
export const anchor='    // Default HTTP fetch transport\n';
export const route="    if(objectID===0 && method===0 && args?.methodID===166476653) return requestOwnedHTTP(runtimeURL(),clientId,objectID,method,windowName,args,RuntimeError);\n";
export function patchOwnedHTTP(source){
  if(createHash('sha256').update(source).digest('hex')!==digest||source.split(anchor).length!==2)throw Error('Wails HTTP source changed; revalidate worker ownership');
  const copy=readFileSync(new URL('./wails-owned-http.mjs',import.meta.url),'utf8');
  const http=source.split(anchor)[1].split('\n}\n// sendChunked')[0];
  const chunk=source.split('async function sendChunked(')[1].split('\nconst androidBridge')[0];
  if(!copy.includes(http)||!copy.includes('async function sendChunked('+chunk))throw Error('Owned HTTP copy differs from pinned upstream');
  const bindings=readFileSync(new URL('./bindings/github.com/aurakimjh/archscope/apps/engine-native/cmd/archscope-app/captureservice.ts',import.meta.url),'utf8');
  if(!/function OpenCaptureFile\(path: string\)[^{]*\{\s+return \$Call.ByID\(166476653, path\)/.test(bindings))throw Error('OpenCaptureFile binding identity changed');
  return 'import {requestOwnedHTTP} from '+JSON.stringify(helper)+';\n'+source.replace(anchor,route+anchor);
}
export function ownedHTTPPlugin(){let patched=false;return {name:'archscope-owned-http',apply:'build',enforce:'pre',transform(source,id){if(!id.replaceAll('\\','/').split('?')[0].endsWith('/node_modules/@wailsio/runtime/dist/runtime.js'))return null;patched=true;return {code:patchOwnedHTTP(source),map:null};},generateBundle(_options,bundle){if(!patched||!Object.values(bundle).some(f=>/httpResponse\.worker-[^.]+\.js$/.test(f.fileName)))throw Error('Owned HTTP transform or worker missing');}};}

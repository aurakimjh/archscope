import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const expectedSHA256='2d62e54fdc5e44efaba0699176ac04346613bd0e59e286a081013236cc54e17d';
export const original='return response.json();';
export const replacement='return readWailsJSONResponse(response);';
const helper=fileURLToPath(new URL('./src/bridge/runtimeJSONResponse.ts',import.meta.url)).replaceAll('\\','/');
export const runtimeJSONImport=`import {readWailsJSONResponse} from ${JSON.stringify(helper)};\n`;

export function patchWailsJSONResponse(source) {
  if(createHash('sha256').update(source).digest('hex')!==expectedSHA256 || source.split(original).length!==2)
    throw Error('Wails JSON response source changed; revalidate the owned worker reader');
  return runtimeJSONImport+source.replace(original,replacement);
}

export function wailsJSONResponsePlugin() {
  let patched=false;
  return {
    name:'archscope-owned-json-response',apply:'build',enforce:'pre',
    transform(code,id) {
      if(!id.replaceAll('\\','/').split('?')[0].endsWith('/node_modules/@wailsio/runtime/dist/runtime.js')) return null;
      const result=patchWailsJSONResponse(code);patched=true;return {code:result,map:null};
    },
    generateBundle(_options,bundle) {
      if(!patched) throw Error('Owned JSON response reader was not applied');
      if(!Object.values(bundle).some(file=>/^.*jsonResponse\.worker-[^.]+\.js$/.test(file.fileName)))
        throw Error('Owned JSON response worker was not emitted');
    },
  };
}

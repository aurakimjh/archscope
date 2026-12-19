import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {patchWailsJSONResponse, replacement, wailsJSONResponsePlugin} from '../apps/engine-native/cmd/archscope-app/frontend/wails-json-response.mjs';
const runtime = await readFile(new URL('../apps/engine-native/cmd/archscope-app/frontend/node_modules/@wailsio/runtime/dist/runtime.js', import.meta.url), 'utf8');
const consume = new (Object.getPrototypeOf(async function(){}).constructor)('response', replacement);

test('pinned transform changes only successful JSON consumption; wrong dependency fails closed',()=>{
 const patched=patchWailsJSONResponse(runtime);
 assert.equal(patched.replace(replacement,'return response.json();'),runtime);
 assert(patched.includes('const json = await response.json();'));
 assert.throws(()=>patchWailsJSONResponse(runtime+'\n'),/source changed/);
 const plugin=wailsJSONResponsePlugin();
 assert.equal(plugin.transform(runtime,'/other/runtime.js'),null);
 assert.throws(()=>plugin.generateBundle(),/not applied/);
 assert.equal(plugin.transform(runtime,'C:\\project\\node_modules\\@wailsio\\runtime\\dist\\runtime.js').code,patched);
 assert.doesNotThrow(()=>plugin.generateBundle());
});

test('complete body, Unicode, BOM, negative zero and opaque values equal standard Response.json',async()=>{
 const value={body:'x'.repeat(1024*900),unicode:'한글 😀',zero:-0,unknown:{array:[null,true,false,'\u0000',123.5]}};
 const json=JSON.stringify(value).replace('"zero":0','"zero":-0');
 for(const bytes of [new TextEncoder().encode(json),new Uint8Array([239,187,191,...new TextEncoder().encode('{"body":"한글 😀"}')])]){
  const expected=await new Response(bytes).json();
  const actual=await consume(new Response(bytes));
  assert.deepEqual(actual,expected);
  if('zero' in actual)assert(Object.is(actual.zero,-0));
 }
});

test('stream chunks split UTF-8/BOM and malformed UTF-8 retain browser JSON semantics',async()=>{
 for(const bytes of [new Uint8Array([239,187,191,...new TextEncoder().encode('{"body":"한글 😀"}')]),new Uint8Array([123,34,120,34,58,34,255,34,125])]){
  const stream=()=>new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(new Uint8Array([b]));c.close();}}));
  assert.deepEqual(await consume(stream()),await stream().json());
 }
});

test('invalid, empty, already-consumed and failed stream bodies reject rather than silently truncate',async()=>{
 for(const body of ['', '{broken', '{"incomplete":'])await assert.rejects(consume(new Response(body)),SyntaxError);
 const used=new Response('{}');await used.text();await assert.rejects(consume(used),TypeError);
 const broken=()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"x":'));c.error(new TypeError('synthetic read failed'));}}));
 await assert.rejects(consume(broken()),TypeError);await assert.rejects(broken().json(),TypeError);
});

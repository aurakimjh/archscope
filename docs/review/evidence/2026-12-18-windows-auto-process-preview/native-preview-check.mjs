import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const [exeArg, chromeArg, dirArg, arch] = process.argv.slice(2);
if (!exeArg || !chromeArg || !dirArg || !["amd64","386"].includes(arch)) throw Error("Usage: node native-preview-check.mjs <CDP exe> <Chrome exe> <fresh scratch> amd64|386");
const dir=resolve(dirArg), profile=join(dir,"app-profile");
await mkdir(dir); await mkdir(profile);
const desc=join(profile,"controller.json");
const server=createServer();
server.listen(0,"127.0.0.1");await once(server,"listening");
const port=server.address().port;await new Promise(r=>server.close(r));
const app=spawn(resolve(exeArg),["--automation-descriptor",desc],{env:{...process.env,ARCHSCOPE_E2E_CDP_PORT:String(port)},stdio:"ignore"});
let appError;app.on("error",e=>{appError=String(e)});
let chrome,chromeError,ws,stage="launch";
const report={arch,scope:"Owned Windows WebView2 and isolated Chrome; read-only discovery; no CA or system proxy mutation",checks:[],passed:false};
async function wait(read,ms=25000){
  const end=Date.now()+ms;let err;
  while(Date.now()<end){try{const x=await read();if(x)return x}catch(e){err=e}await delay(80)}
  throw err??Error("Timed out");
}
function check(name,detail){report.checks.push({name,passed:true,detail});console.log(name,JSON.stringify(detail));}
function require(value,message){if(!value)throw Error(message);}
try {
  const info=await wait(async()=>JSON.parse(await readFile(desc,"utf8")));
  const endpoint=new URL(info.url);
  require(info.pid===app.pid && info.schemaVersion===1 && endpoint.hostname==="127.0.0.1" && endpoint.protocol==="http:" && endpoint.pathname==="/v1/control" && /^[a-f\d]{64}$/.test(info.token),"Unexpected owned controller");
  const control=async(command,params={})=>{
    const id=randomUUID(),response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+info.token},body:JSON.stringify({id,command,params}),signal:AbortSignal.timeout(10000)});
    const result=await response.json();
    require(response.ok&&result.ok&&result.id===id,command+" failed");
    return result.result;
  };
  report.embeddedBase=(await control("capabilities")).buildCommit;
  const beforeSession=await control("status");
  const target=await wait(async()=>(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page"&&x.webSocketDebuggerUrl));
  const url=new URL(target.webSocketDebuggerUrl);require(url.hostname==="127.0.0.1"&&Number(url.port)===port,"Unexpected owned WebView");
  ws=new WebSocket(url.href);await once(ws,"open");
  let id=0;const pending=new Map();
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id,timer=setTimeout(()=>{pending.delete(key);reject(Error(method+" timed out"))},15000);pending.set(key,{resolve,reject,timer});ws.send(JSON.stringify({id:key,method,params}))});
  const ev=async code=>{const r=await send("Runtime.evaluate",{expression:`(async()=>{${code}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
  const scopeSelector=`[...document.querySelectorAll('.http-capture-controls select')].find(s=>s.querySelector('option[value=selected]'))`;
  const backendSelector=`[...document.querySelectorAll('.http-capture-controls select')].find(s=>s.querySelector('option[value=windows_system_proxy]'))`;
  const listSelector=`document.querySelector('[data-process-list]')`;
  const snapshot=()=>ev(`
    const root=document.querySelector('.http-live-panel'),list=${listSelector},scope=${scopeSelector},backend=${backendSelector};
    const rows=list?[...list.querySelectorAll('[data-process-row]')]:[];
    return {scope:scope?.value,backend:backend?.value,mode:list?.dataset.processList??null,
      status:list?.querySelector('[data-process-status]')?.dataset.processStatus,
      statusText:list?.querySelector('[data-process-status]')?.textContent.trim(),
      rows:rows.length,checkboxes:rows.filter(r=>r.querySelector('input[type=checkbox]')).length,
      checked:rows.filter(r=>r.querySelector('input:checked')).length,
      ownedApp:rows.some(r=>r.dataset.processRow===String(${app.pid})),ownedChrome:rows.some(r=>r.dataset.processRow===String(${chrome?.pid??-1})),
      chromeRows:rows.filter(r=>r.textContent.toLowerCase().includes('chrome.exe')).length,
      show:list?.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')??null,
      caDisabled:[...root.querySelectorAll('button')].find(b=>/Install CA|CA \\uC124\\uCE58/.test(b.textContent))?.disabled,
      optionsOpen:root.querySelector('.http-capture-options')?.open};
  `);
  const choose=async(selector,value)=>ev(`const s=${selector};s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));`);
  const ready=async(mode,scope)=>wait(async()=>{const s=await snapshot();return s.mode===mode&&s.scope===scope&&s.status==="ready"&&s.ownedApp?s:false});
  stage="default automatic preview";
  await wait(()=>ev("return !!document.querySelector('.desktop-ribbon')&&!!document.querySelector('.tool-pane')?.firstElementChild"));
  await ev("if(document.querySelector('.tool-pane')?.dataset.route!=='http_capture'){document.querySelector('[data-ribbon-tab=http]').click();document.querySelector('[data-ribbon-command=\"navigate:http_capture\"]')?.click();}");
  await wait(()=>ev("return !!document.querySelector('.http-live-panel .http-capture-controls select option[value=windows_system_proxy]')"));
  const initial=await ready("inspect","current_session");
  require(initial.backend==="windows_system_proxy"&&initial.rows>0&&initial.checkboxes===0&&initial.caDisabled===true&&initial.optionsOpen===false,"Default preview must be read-only and independent of CA");
  check("default automatic current-session process discovery before CA consent",initial);
  stage="read-only collapse";
  await ev(`${listSelector}.querySelector('[aria-expanded]').click()`);
  const closed=await wait(async()=>{const s=await snapshot();return s.show==="false"&&s.rows===0?s:false});
  require(closed.scope==="current_session"&&closed.status==="ready","Collapse changed scope or lost status");
  await ev(`${listSelector}.querySelector('[aria-expanded]').click()`);
  check("collapse preserves count and scope; expand restores rows",await ready("inspect","current_session"));
  stage="actual Chrome";
  chrome=spawn(resolve(chromeArg),["--headless=new","--no-first-run","--no-default-browser-check","--disable-background-networking","--user-data-dir="+join(dir,"chrome-profile"),"about:blank"],{stdio:"ignore",windowsHide:true});
  chrome.on("error",e=>{chromeError=String(e)});
  await wait(async()=> (await control("processes")).some(p=>p.key?.pid===chrome.pid),4000);
  await ev(`${listSelector}.querySelector('[data-process-refresh]').click()`);
  const chromeRow=await wait(async()=>{const s=await snapshot();return s.status==="ready"&&s.ownedChrome?s:false},4000);
  require(chromeRow.checkboxes===0&&chromeRow.scope==="current_session"&&chromeRow.caDisabled===true,"Chrome preview changed recording scope or CA");
  check("actual owned Chrome displayed in unchanged default recording scope",chromeRow);
  const shot=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(dir,"automatic-preview.png"),Buffer.from(shot.data,"base64"));
  stage="refresh after Chrome exit";
  if(chrome?.pid&&chrome.exitCode===null&&chrome.signalCode===null){const closed=once(chrome,"exit").catch(()=>{});chrome.kill();await Promise.race([closed,delay(5000)])}
  await wait(async()=>!(await control("processes")).some(p=>p.key?.pid===chrome?.pid));
  await ev(`${listSelector}.querySelector('[data-process-refresh]').click()`);
  const refreshed=await wait(async()=>{const s=await snapshot();return s.status==="ready"&&s.ownedApp&&!s.ownedChrome?s:false});
  check("refresh removes exited Chrome and retains owned app",refreshed);
  stage="all sessions";
  await choose(scopeSelector,"all_sessions");
  const all=await ready("inspect","all_sessions");
  require(all.checkboxes===0,"Broad scope exposed process selection");
  check("all-sessions remains inspect-only",all);
  stage="selected scope";
  await choose(scopeSelector,"selected");
  const sel=await ready("select","selected");
  require(sel.checkboxes===sel.rows&&sel.rows>0,"Selected scope lacks selectable rows");
  await ev(`${listSelector}.querySelector('[data-process-row="${app.pid}"] input').click()`);
  const checked=await wait(async()=>{const s=await snapshot();return s.checked===1?s:false});
  check("selected scope preserves explicit process-selection controls",checked);
  stage="scope isolation";
  await choose(scopeSelector,"current_session");
  const returned=await ready("inspect","current_session");
  require(returned.checkboxes===0&&returned.checked===0,"Read-only scope allowed selection");
  check("return to current-session remains read-only",returned);
  stage="explicit proxy compatibility";
  await choose(backendSelector,"explicit_proxy");
  await wait(async()=>{const s=await snapshot();return s.backend==="explicit_proxy"&&s.scope==="current_session"&&s.mode===null?s:false});
  await choose(scopeSelector,"selected");
  const explicit=await ready("select","selected");
  require(explicit.checkboxes===explicit.rows,"Explicit proxy selection regressed");
  check("explicit proxy retains selected scope only",explicit);
  const afterSession=await control("status");
  require(JSON.stringify(beforeSession)===JSON.stringify(afterSession),"Capture session changed");
  check("no capture session started or changed", {state:afterSession?.state??null,sessionIdPresent:!!afterSession?.sessionId});
  report.passed=true;
}catch(e){report.error=stage+": "+String(e);report.appError=appError??null;report.chromeError=chromeError??null;report.chromeExitCode=chrome?.exitCode??null;process.exitCode=1}
finally{
  ws?.close();
  for(const child of [app,chrome])if(child?.pid&&child.exitCode===null&&child.signalCode===null){const exited=once(child,"exit").catch(()=>{});child.kill();await Promise.race([exited,delay(5000)])}
  await writeFile(join(dir,"preview-result.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({arch,passed:report.passed,checks:report.checks.length,error:report.error}));
}

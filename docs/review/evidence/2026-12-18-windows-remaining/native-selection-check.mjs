import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const [exeArg, chromeArg, dirArg, arch] = process.argv.slice(2);
if (!exeArg || !chromeArg || !dirArg || !["amd64","386"].includes(arch)) throw Error("Usage: node native-selection-check.mjs <CDP exe> <Chrome exe> <fresh scratch> amd64|386");
const dir=resolve(dirArg), profile=join(dir,"app-profile");
await mkdir(dir); await mkdir(profile);
const desc=join(profile,"controller.json");
const server=createServer();
server.listen(0,"127.0.0.1");await once(server,"listening");
const port=server.address().port;await new Promise(r=>server.close(r));
const app=spawn(resolve(exeArg),["--automation-descriptor",desc],{env:{...process.env,ARCHSCOPE_E2E_CDP_PORT:String(port)},stdio:["ignore","ignore","pipe"]});
let appError;app.on("error",e=>{appError=String(e)});
let launchPanic=false;app.stderr.on("data",chunk=>{if(String(chunk).includes("panic: compileCallback"))launchPanic=true;});
let chrome,chromeError,ws,stage="launch";
const report={arch,scope:"Owned Windows WebView2 and isolated Chrome; multi-selection and CA status; no CA or system proxy mutation",checks:[],passed:false};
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
    const ca=root?.querySelector('[data-capture-ca-status]');
    return {scope:scope?.value,backend:backend?.value,mode:list?.dataset.processList??null,
      status:list?.querySelector('[data-process-status]')?.dataset.processStatus,
      rows:rows.length,checkboxes:rows.filter(r=>r.querySelector('input[type=checkbox]')).length,
      checked:rows.filter(r=>r.querySelector('input:checked')).length,
      selectedCount:Number(list?.querySelector('[data-selected-process-count]')?.dataset.selectedProcessCount??0),
      chips:list?.querySelector('[data-selected-processes]')?.children.length??0,
      ownedApp:rows.some(r=>r.dataset.processRow===String(${app.pid})),
      ownedChrome:rows.some(r=>r.dataset.processRow===String(${chrome?.pid??-1})),
      caState:ca?.dataset.captureCaStatus, caTextPresent:!!ca?.textContent.trim(),
      caDisabled:[...root.querySelectorAll('button')].find(b=>/Install CA|CA \\uC124\\uCE58/.test(b.textContent))?.disabled,
      optionsOpen:root.querySelector('.http-capture-options')?.open,startDisabled:root.querySelector('[data-capture-start]')?.disabled};`);
  const choose=async(selector,value)=>ev(`const s=${selector};s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));`);
  const ready=async(mode,scope)=>wait(async()=>{const s=await snapshot();return s.mode===mode&&s.scope===scope&&s.status==="ready"&&s.ownedApp?s:false});
  const shot=async name=>{const s=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(dir,name),Buffer.from(s.data,"base64"))};
  stage="default automatic process selection";
  await wait(()=>ev("return !!document.querySelector('.desktop-ribbon')&&!!document.querySelector('.tool-pane')?.firstElementChild"));
  await ev("if(document.querySelector('.tool-pane')?.dataset.route!=='http_capture'){document.querySelector('[data-ribbon-tab=http]').click();document.querySelector('[data-ribbon-command=\"navigate:http_capture\"]')?.click();}");
  await wait(()=>ev("return !!document.querySelector('.http-live-panel .http-capture-controls select option[value=windows_system_proxy]')"));
  const initial=await ready("inspect","current_session");
  require(initial.backend==="windows_system_proxy"&&initial.rows>0&&initial.checkboxes===initial.rows&&initial.selectedCount===0&&initial.caState==="absent"&&initial.startDisabled===true&&initial.caDisabled===true&&initial.optionsOpen===false,"Default scope, process list or CA status invalid");
  check("default shows selectable processes and explicit absent CA before consent",initial);await shot("ca-status-absent.png");
  stage="CA status navigation";
  await ev("document.querySelector('[data-capture-ca-status]').click()");
  const settings=await wait(async()=>{const s=await snapshot();return s.optionsOpen&&s.caState==="absent"?s:false});
  require(settings.caDisabled===true,"CA install should require consent");check("CA badge opens consent/settings without installing",settings);
  await ev("document.querySelector('#http-capture-options input[type=checkbox]').click()");
  const acknowledged=await wait(async()=>{const s=await snapshot();return s.caDisabled===false?s:false});
  require(acknowledged.caState==="absent","Consent changed trust status");check("user consent enables CA install without changing trust",acknowledged);
  await ev("document.querySelector('#http-capture-options > summary').click()");
  stage="controlled Chrome discovery";
  chrome=spawn(resolve(chromeArg),["--headless=new","--no-first-run","--no-default-browser-check","--disable-background-networking","--user-data-dir="+join(dir,"chrome-profile"),"about:blank"],{stdio:"ignore",windowsHide:true});
  chrome.on("error",e=>{chromeError=String(e)});
  await wait(async()=> (await control("processes")).some(p=>p.key?.pid===chrome.pid),8000);
  await ev(`${listSelector}.querySelector('[data-process-refresh]').click()`);
  const chromeRow=await wait(async()=>{const s=await snapshot();return s.status==="ready"&&s.ownedChrome?s:false},8000);
  require(chromeRow.scope==="current_session"&&chromeRow.selectedCount===0,"Discovery must not change scope");
  check("actual owned Chrome discovered without changing scope",chromeRow);
  stage="direct multi-selection";
  await ev(`${listSelector}.querySelector('[data-process-row="${app.pid}"] input').click()`);
  await wait(async()=>{const s=await snapshot();return s.scope==="selected"&&s.checked===1&&s.selectedCount===1&&s.startDisabled===false?s:false});
  await ev(`${listSelector}.querySelector('[data-process-row="${chrome.pid}"] input').click()`);
  const multi=await wait(async()=>{const s=await snapshot();return s.scope==="selected"&&s.selectedCount===2&&s.checked===2&&s.chips===2&&!s.startDisabled?s:false});
  check("two directly checked PIDs accumulate, scope narrows and Start enables",multi);
  stage="search keeps selections";
  await ev(`const input=${listSelector}.querySelector('input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,String(${chrome.pid}));input.dispatchEvent(new Event('input',{bubbles:true}));`);
  const searched=await wait(async()=>{const s=await snapshot();return s.ownedChrome&&s.rows<multi.rows&&s.selectedCount===2&&s.chips===2?s:false});
  check("PID search preserves hidden selections",searched);
  await ev(`const input=${listSelector}.querySelector('input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"");input.dispatchEvent(new Event('input',{bubbles:true}));`);
  await wait(async()=>{const s=await snapshot();return s.rows===multi.rows?s:false});
  stage="browser group additive";
  await choose(`${listSelector}.querySelector('select')`,"chrome.exe");
  const grouped=await wait(async()=>{const s=await snapshot();return s.selectedCount>=2&&s.chips===s.selectedCount&&s.checked===s.selectedCount&&!s.startDisabled?s:false});
  require(await ev(`return ${listSelector}.querySelector('[data-process-row="${app.pid}"] input').checked`),"Browser group dropped existing process");
  check("browser group adds to prior selection without duplicates",grouped);await shot("multi-selected.png");
  stage="refresh retained";
  await ev(`${listSelector}.querySelector('[data-process-refresh]').click()`);
  const refreshed=await wait(async()=>{const s=await snapshot();return s.status==="ready"&&s.selectedCount===grouped.selectedCount&&s.checked===grouped.checked&&!s.startDisabled?s:false});
  check("refresh retains selected process identities",refreshed);
  stage="deselect and clear";
  await ev(`${listSelector}.querySelector('[data-process-row="${app.pid}"] input').click()`);
  const deselected=await wait(async()=>{const s=await snapshot();return s.selectedCount===grouped.selectedCount-1?s:false});
  check("deselect one keeps other checked PIDs",deselected);
  await ev(`${listSelector}.querySelector('[data-clear-process-selection]').click()`);
  const cleared=await wait(async()=>{const s=await snapshot();return s.scope==="selected"&&s.selectedCount===0&&s.checked===0&&s.startDisabled?s:false});
  check("clear cannot silently broaden capture and disables Start",cleared);
  stage="exited selected process";
  await ev(`${listSelector}.querySelector('[data-process-row="${chrome.pid}"] input').click()`);
  await wait(async()=>{const s=await snapshot();return s.selectedCount===1&&!s.startDisabled?s:false});
  if(chrome?.pid&&chrome.exitCode===null&&chrome.signalCode===null){const closed=once(chrome,"exit").catch(()=>{});chrome.kill();await Promise.race([closed,delay(5000)])}
  await wait(async()=>!(await control("processes")).some(p=>p.key?.pid===chrome?.pid));
  await ev(`${listSelector}.querySelector('[data-process-refresh]').click()`);
  const exited=await wait(async()=>{const s=await snapshot();return s.status==="ready"&&!s.ownedChrome&&s.selectedCount===1&&s.startDisabled?s:false});
  check("exited PID remains visible as selection but blocks Start",exited);
  await choose(scopeSelector,"current_session");
  const broad=await ready("inspect","current_session");require(broad.selectedCount===0&&broad.checked===0,"Scope switch left stale choices");check("explicit broader scope clears previous selections",broad);
  stage="explicit proxy compatibility";
  await choose(backendSelector,"explicit_proxy");
  await wait(async()=>{const s=await snapshot();return s.backend==="explicit_proxy"&&s.scope==="current_session"&&s.mode===null?s:false});
  await choose(scopeSelector,"selected");
  const explicit=await ready("select","selected");require(explicit.checkboxes===explicit.rows&&explicit.startDisabled,"Explicit proxy selection regressed");
  check("explicit proxy supports selected processes",explicit);
  const afterSession=await control("status");require(JSON.stringify(beforeSession)===JSON.stringify(afterSession),"Capture session changed");
  check("no capture started, CA installed or system proxy changed",{state:afterSession?.state??null,sessionIdPresent:!!afterSession?.sessionId});
  report.passed=true;
}catch(e){report.error=stage+": "+String(e);report.appError=appError??null;report.appExitCode=app.exitCode??null;report.compileCallbackPanic=launchPanic;report.chromeError=chromeError??null;report.chromeExitCode=chrome?.exitCode??null;process.exitCode=1}
finally{
  ws?.close();
  for(const child of [app,chrome])if(child?.pid&&child.exitCode===null&&child.signalCode===null){const exited=once(child,"exit").catch(()=>{});child.kill();await Promise.race([exited,delay(5000)])}
  await writeFile(join(dir,"selection-result.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({arch,passed:report.passed,checks:report.checks.length,error:report.error}));
}

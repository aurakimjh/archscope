import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const [exeArg, chromeArg, scratchArg] = process.argv.slice(2);
if (!exeArg || !chromeArg || !scratchArg) throw Error("Usage: node process-ui-check.mjs <CDP build> <Chrome exe> <fresh directory>");
const dir = resolve(scratchArg), profile = join(dir, "app-profile");
await mkdir(dir); await mkdir(profile);
const desc = join(profile, "controller.json");
const server = createServer();
server.listen(0,"127.0.0.1"); await once(server,"listening");
const port = server.address().port; await new Promise(r => server.close(r));
const report = { scope: "Owned Windows WebView2 and isolated Chrome profile; read-only process listing; no CA or proxy mutation", checks: [], passed: false };
let chrome,chromeError;
function launchChrome(){
  chrome=spawn(resolve(chromeArg), ["--headless=new","--no-first-run","--no-default-browser-check","--disable-background-networking","--user-data-dir="+join(dir,"chrome-profile"),"about:blank"], {stdio:"ignore",windowsHide:true});
  chrome.on("error",e=>{chromeError=String(e)});
}
const app = spawn(resolve(exeArg), ["--automation-descriptor",desc], {env:{...process.env,ARCHSCOPE_E2E_CDP_PORT:String(port)},stdio:"ignore"});
let appError; app.on("error",e=>{appError=String(e)});
let ws, stage="launch";
async function wait(read,ms=25000) {
  const end=Date.now()+ms; let err;
  while(Date.now()<end){try{const value=await read();if(value)return value;}catch(e){err=e;} await delay(150)}
  throw err??Error("Timed out");
}
function pass(name, evidence){ report.checks.push({name,passed:true,evidence});console.log(name,JSON.stringify(evidence)); }
try {
  const info=await wait(async()=>JSON.parse(await readFile(desc,"utf8")));
  const endpoint=new URL(info.url);
  if(info.pid!==app.pid||endpoint.hostname!=="127.0.0.1"||endpoint.pathname!=="/v1/control"||endpoint.protocol!=="http:"||!/^[a-f\d]{64}$/.test(info.token)) throw Error("Unexpected owned controller");
  const control=async(command,params={})=>{
    const id=randomUUID();
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+info.token},body:JSON.stringify({id,command,params}),signal:AbortSignal.timeout(10000)});
    const value=await response.json();if(!response.ok||!value.ok||value.id!==id) throw Error(command+" failed");
    return value.result;
  };
  const caps=await control("capabilities");
  report.buildCommit=caps.buildCommit;
  stage="native process list";
  const items=await control("processes");
  const own=items.find(p=>p.key?.pid===app.pid);
  const chromeMatches=items.filter(p=>/^chrome(?:\.exe)?$/i.test(p.name??"")), chromeOwn=chromeMatches.some(p=>p.key?.pid===chrome?.pid);
  report.native={count:items.length,ownedAppVisible:!!own,ownedChromeVisible:chromeOwn,chromeCount:chromeMatches.length,chromeLaunchError:chromeError??null,chromeExitCode:chrome?.exitCode,chromeSignal:chrome?.signalCode};
  if(!own)throw Error("Owned app absent from native process list");
  pass("native process list returns owned process",report.native);
  const target=await wait(async()=> (await (await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page"&&x.webSocketDebuggerUrl));
  const url=new URL(target.webSocketDebuggerUrl);if(url.hostname!=="127.0.0.1"||Number(url.port)!==port)throw Error("Unexpected owned WebView");
  ws=new WebSocket(url.href);await once(ws,"open");
  let id=0;const pending=new Map();
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id,timer=setTimeout(()=>{pending.delete(key);reject(Error(method+" timed out"))},15000);pending.set(key,{resolve,reject,timer});ws.send(JSON.stringify({id:key,method,params}))});
  const ev=async code=>{const r=await send("Runtime.evaluate",{expression:`(async()=>{${code}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
  stage="HTTP page";
  await wait(()=>ev("return !!document.querySelector('.desktop-ribbon')&&!!document.querySelector('.tool-pane')?.firstElementChild"));
  await ev("if(document.querySelector('.tool-pane')?.dataset.route!=='http_capture'){document.querySelector('[data-ribbon-tab=http]').click();document.querySelector('[data-ribbon-command=\"navigate:http_capture\"]')?.click();}");
  await wait(()=>ev("return !!document.querySelector('.http-live-panel .http-capture-controls select option[value=windows_system_proxy]')"));
  const state=()=>ev(`const root=document.querySelector('.http-live-panel');const scope=[...root.querySelectorAll('select')].find(s=>s.querySelector('option[value=selected]'));const method=[...root.querySelectorAll('select')].find(s=>s.querySelector('option[value=windows_system_proxy]')); const field=root.querySelector('.http-capture-controls > fieldset');return {scope:scope?.value,method:method?.value,fieldPresent:!!field,rows:field?[...field.querySelectorAll('label')].filter(l=>l.querySelector('input[type=checkbox]')).length:0,chromeRows:field?[...field.querySelectorAll('label')].filter(l=>l.querySelector('input[type=checkbox]')&&/chrome(?:\\.exe)?\\s*\\[/i.test(l.innerText)).length:0,chromeLabels:field?[...field.querySelectorAll('label')].filter(l=>l.innerText.toLowerCase().includes('chrome')||l.innerText.includes('[${chrome?.pid}]')).map(l=>l.innerText):[],ownedChromeRow:field?[...field.querySelectorAll('label')].some(l=>l.innerText.includes('[${chrome?.pid}]')):false,ownedAppRow:field?[...field.querySelectorAll('label')].some(l=>l.innerText.includes('[${app.pid}]')):false,optionsOpen:root.querySelector('.http-capture-options')?.open,caInstallDisabled:[...root.querySelectorAll('button')].find(b=>/Install CA|CA \\uC124\\uCE58/.test(b.textContent))?.disabled}`);
  const before=await state();
  report.defaultState=before;console.log("initial scope",JSON.stringify(before));
  if(!["current_session","all_sessions"].includes(before.scope)||before.fieldPresent)throw Error("Unexpected default process scope: "+JSON.stringify(before));
  pass("current-session scope intentionally hides picker",before);
  stage="selected scope";
  launchChrome();
  await wait(async()=>{const list=await control("processes");return list.some(p=>p.key?.pid===chrome?.pid)?true:false},4000);
  report.ownedChromeDetectedAfterUIReady=true;
  await ev(`const s=[...document.querySelectorAll('.http-live-panel select')].find(n=>n.querySelector('option[value=selected]'));s.value='selected';s.dispatchEvent(new Event('change',{bubbles:true}));`);
  const selected=await wait(async()=>{const s=await state();return s.fieldPresent&&s.rows>0&&s.ownedAppRow?s:false});
  if(selected.method!=="windows_system_proxy"||selected.caInstallDisabled!==true)throw Error("Expected automatic proxy and unapproved CA install");
  pass("selected-process list populated before CA consent",selected);report.chromeVerifiedAtSelection=selected.ownedChromeRow;
  if(selected.ownedChromeRow){const shot=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(dir,"selected-processes.png"),Buffer.from(shot.data,"base64"));}
  stage="refresh";
  await ev(`document.querySelector('.http-capture-controls > fieldset button').click()`);
  await delay(750);const refreshed=await wait(async()=>{const s=await state();return s.rows>0&&s.ownedAppRow?s:false});
  const later=await control("processes");report.afterRefresh={ui:refreshed,nativeCount:later.length,nativeChromeCount:later.filter(p=>/^chrome(?:\.exe)?$/i.test(p.name??"")).length,nativeOwnedChromeVisible:later.some(p=>p.key?.pid===chrome?.pid),chromeExitCode:chrome?.exitCode,chromeSignal:chrome?.signalCode};console.log("refresh diagnosis",JSON.stringify(report.afterRefresh));
  if(report.afterRefresh.nativeOwnedChromeVisible&&!refreshed.ownedChromeRow)throw Error("Native Chrome visible but absent from UI");
  pass("refresh retains process list",refreshed);
  report.chromeVerified=report.chromeVerifiedAtSelection||(report.afterRefresh.nativeOwnedChromeVisible&&refreshed.ownedChromeRow);
  stage="refresh after Chrome exits";
  if(chrome?.pid&&chrome.exitCode===null&&chrome.signalCode===null) {
    const exited=once(chrome,"exit").catch(()=>{});chrome.kill();await Promise.race([exited,delay(5000)]);
  }
  await wait(async()=>!(await control("processes")).some(p=>p.key?.pid===chrome?.pid));
  await ev(`document.querySelector('.http-capture-controls > fieldset button').click()`);
  const removed=await wait(async()=>{const s=await state();return s.ownedAppRow&&!s.ownedChromeRow?s:false});
  pass("refresh removes terminated owned Chrome",removed);
  if(!report.chromeVerified)throw Error("Chrome UI row not verified on this attempt");report.passed=true;
} catch(e) {report.error=stage+": "+String(e);report.appError=appError??null;process.exitCode=1}
finally {
  ws?.close();
  for(const child of [app,chrome]) if(child?.pid&&child.exitCode===null&&child.signalCode===null){
    const exited=once(child,"exit").catch(()=>{});child.kill();await Promise.race([exited,delay(5000)])
  }
  await writeFile(join(dir,"process-ui-result.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));
}

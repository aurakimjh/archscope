// A fresh, descriptor-owned Chrome instance. No user profile, proxy override,
// TLS exception or certificate-error bypass is used.
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
const exec=promisify(execFile),delay=ms=>new Promise(r=>setTimeout(r,ms));
const ownershipScript=fileURLToPath(new URL('../inspect-owned-chrome.ps1',import.meta.url));
export async function launchOwnedChrome(executable,profile){
 await mkdir(profile,{recursive:false});
 const child=spawn(executable,['--headless=new','--user-data-dir='+profile,'--remote-debugging-port=0','--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore',windowsHide:true});
 let launchError;child.once('error',e=>launchError=e);
 let port;
 try{
  for(let i=0;i<120;i++){if(launchError)throw launchError;assert.equal(child.exitCode,null,'Owned Chrome exited');try{port=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port>0)break;}catch{}await delay(250);}
  assert(Number.isInteger(port)&&port>0&&port<65536,'Owned Chrome debug port unavailable');
  let startTime='';
  const inspect=async()=>{
   const {stdout}=await exec('powershell.exe',['-NoProfile','-File',ownershipScript,'-RootProcessId',String(child.pid),'-ExpectedExecutable',executable,'-ExpectedProfile',profile,'-DebugPort',String(port),...(startTime?['-ExpectedStartTime',startTime]:[])],{windowsHide:true,timeout:15000});
   const result=JSON.parse(stdout);assert(result.debugListenerOwned);startTime=result.startTime;return result;
  };
  await inspect();
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(5000)})).json();
  const page=targets.find(p=>p.type==='page'&&p.url==='about:blank');assert(page);
  const endpoint=new URL(page.webSocketDebuggerUrl);assert.equal(endpoint.hostname,'127.0.0.1');assert.equal(Number(endpoint.port),port);assert.equal(endpoint.protocol,'ws:');
  const socket=new WebSocket(endpoint.href),pending=new Map();let sequence=0,closed=false,lastResponse=null,lastFailure=null;
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Owned Chrome socket timeout')),5000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Owned Chrome socket failed'));},{once:true});});
  const fail=()=>{closed=true;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Owned Chrome connection closed'));}pending.clear();};
  socket.addEventListener('close',fail);socket.addEventListener('error',fail);
  let targetURL='';
  socket.addEventListener('message',event=>{
   const message=JSON.parse(event.data);
   if(message.method==='Network.responseReceived'&&message.params.type==='Document'&&message.params.response.url===targetURL){const r=message.params.response;lastResponse={status:r.status,protocol:r.protocol,fromDiskCache:!!r.fromDiskCache,fromServiceWorker:!!r.fromServiceWorker};}
   if(message.method==='Network.loadingFailed'&&message.params.type==='Document')lastFailure={errorText:message.params.errorText,canceled:!!message.params.canceled};
   const p=pending.get(message.id);if(!p)return;pending.delete(message.id);clearTimeout(p.timer);message.error?p.reject(Error('Owned Chrome command failed: '+message.error.message)):p.resolve(message.result);
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{assert(!closed);const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Owned Chrome command timed out: '+method));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  await call('Page.enable');await call('Network.enable');await call('Network.setCacheDisabled',{cacheDisabled:true});
  const ready=async(url)=>{
   const response=await call('Runtime.evaluate',{expression:`location.origin===${JSON.stringify(url.origin)} && document.readyState==='complete' && document.title.length>0 && !!document.body && document.body.innerText.length>0`,returnByValue:true});
   return response.result?.value===true;
  };
  return {
   async processIds(){return (await inspect()).members;},
   async navigate(url){await inspect();targetURL=url.href;lastResponse=null;lastFailure=null;const navigation=await call('Page.navigate',{url:url.href});assert(!navigation.errorText,navigation.errorText);},
   async confirm(url){for(let i=0;i<100;i++){if(lastResponse?.status===200&&await ready(url))return true;await delay(200);}return false;},
   observation(){return {response:lastResponse,failure:lastFailure,cacheDisabled:true,profile:'fresh_owned',mode:'headless_actual_chrome'};},
   async close(){if(!closed)await call('Browser.close').catch(()=>{});socket.close();if(child.exitCode===null&&child.signalCode===null){await Promise.race([new Promise(r=>child.once('exit',r)),delay(5000)]);if(child.exitCode===null&&child.signalCode===null)child.kill();}}
  };
 }catch(error){if(child.pid&&child.exitCode===null)child.kill();throw error;}
}

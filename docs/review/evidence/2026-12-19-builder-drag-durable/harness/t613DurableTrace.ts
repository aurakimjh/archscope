// Temporary test observer; archived and removed before restoring production.
export const TRACE_KEY = "archscope:t613-durable-drag:v1";
type Entry = {kind: string; [key: string]: unknown};
type Run = {id:string; counts:Record<string,number>; records:Entry[]; last?:Entry};
type History = {schemaVersion:1; runs:Run[]};
export function appendTrace(raw:string|null, id:string, entry:Entry):History {
  let history:History = {schemaVersion:1,runs:[]};
  if(raw){try{const parsed=JSON.parse(raw);if(parsed?.schemaVersion===1&&Array.isArray(parsed.runs)) history={schemaVersion:1,runs:parsed.runs.filter((run:Run)=>typeof run?.id==="string"&&run.counts&&typeof run.counts==="object"&&Array.isArray(run.records))};}catch{/* Observer storage must not break the app. */}}
  let run=history.runs.find(item=>item.id===id);
  if(!run){run={id,counts:{},records:[]};history.runs.push(run);}
  run.counts[entry.kind]=(run.counts[entry.kind]??0)+1;
  run.last=entry;
  if(!entry.kind.includes("dragover"))run.records=[...run.records,entry].slice(-64);
  history.runs=history.runs.slice(-4);
  return history;
}
let record:((entry:Entry)=>void)|undefined;
export function traceT613(kind:string, fields:Record<string,unknown>={}):void {
  try{record?.({kind,...fields});}catch{/* Never affect product handlers. */}
}
export function installT613Trace():()=>void {
  const id=crypto.randomUUID();
  const out=document.createElement("pre");out.setAttribute("aria-label","T613 persisted drag trace");
  Object.assign(out.style,{position:"fixed",bottom:"2px",right:"2px",zIndex:"9999",pointerEvents:"none",fontSize:"10px",background:"white",color:"black",maxWidth:"1000px",maxHeight:"120px",overflow:"hidden"});
  document.body.append(out);
  record=entry=>{
    const next=appendTrace(localStorage.getItem(TRACE_KEY),id,{...entry,at:Date.now()});
    localStorage.setItem(TRACE_KEY,JSON.stringify(next));
    out.textContent="T613-PERSISTED "+JSON.stringify(next);
  };
  const capture=(event:DragEvent)=>{
    const data=event.type==="drop"?event.dataTransfer?.getData("application/x-archscope-http-request")??"":"";
    traceT613("capture:"+event.type,{trusted:event.isTrusted,target:(event.target as Element).tagName,types:Array.from(event.dataTransfer?.types??[]),x:event.clientX,y:event.clientY,payloadCodeUnits:data.length,payloadUTF8Bytes:new TextEncoder().encode(data).length});
  };
  const bubble=(event:DragEvent)=>traceT613("bubble:"+event.type,{trusted:event.isTrusted,target:(event.target as Element).tagName,types:Array.from(event.dataTransfer?.types??[]),prevented:event.defaultPrevented,dropEffect:event.dataTransfer?.dropEffect});
  const names=["dragstart","dragenter","dragover","drop","dragend"] as const;
  names.forEach(name=>{window.addEventListener(name,capture,true);window.addEventListener(name,bubble);});
  traceT613("ready");
  return ()=>{names.forEach(name=>{window.removeEventListener(name,capture,true);window.removeEventListener(name,bubble);});record=undefined;out.remove();};
}
export function traceT613Draft(method:string,url:string,headers:string,body:string,mode:string,partCount:number):void {
  const match=/^http:\/\/127\.0\.0\.1:1597\/echo\?case=(\d+)$/.exec(url);
  const index=match?Number(match[1]):-1;
  traceT613("draft",{method,urlMatchesFixture:!!match&&index>=0&&index<12,fixtureIndex:index,bodyCodeUnits:body.length,bodyUTF8Bytes:new TextEncoder().encode(body).length,bodyMatchesFixture:index>=0&&index<12&&body===`t613-original-request-${index}-한글`,headersMatchFixture:headers==="Content-Type: text/plain; charset=utf-8",mode,partCount});
}

// Temporary test observer; archived and removed before restoring production.
export const TRACE_KEY = "archscope:t613-pointer-route:v2";
type Entry = {kind: string; [key: string]: unknown};
type Run = {id:string; counts:Record<string,number>; records:Entry[]; last?:Entry; pinned?:Record<string,Entry>};
type History = {schemaVersion:1; runs:Run[]};
export function appendTrace(raw:string|null, id:string, entry:Entry):History {
  let history:History = {schemaVersion:1,runs:[]};
  if(raw){try{const parsed=JSON.parse(raw);if(parsed?.schemaVersion===1&&Array.isArray(parsed.runs)) history={schemaVersion:1,runs:parsed.runs.filter((run:Run)=>typeof run?.id==="string"&&run.counts&&typeof run.counts==="object"&&Array.isArray(run.records))};}catch{/* Observer storage must not break the app. */}}
  let run=history.runs.find(item=>item.id===id);
  if(!run){run={id,counts:{},records:[]};history.runs.push(run);}
  run.counts[entry.kind]=(run.counts[entry.kind]??0)+1;
  run.last=entry;
  if(["draft","capture:drop","drop-handler","load-done","load-error","pointer-summary","source-pointerdown","builder-mounted","builder-unmounted"].includes(entry.kind)){
    run.pinned??={};run.pinned[entry.kind]=entry;
  }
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
  const status=document.createElement("div");status.setAttribute("aria-label","T613 input route status");
  Object.assign(status.style,{position:"fixed",top:"4px",left:"220px",pointerEvents:"none",zIndex:"9999",fontSize:"14px",background:"white",color:"black"});document.body.append(status);
  let nativeQueue=Promise.resolve();let nativeSequence=0;let nativeAcknowledged=0;let nativeError="";
  const nativeStatus=document.createElement("div");nativeStatus.setAttribute("aria-label","T613 native file acknowledgements");
  Object.assign(nativeStatus.style,{position:"fixed",top:"22px",left:"220px",pointerEvents:"none",zIndex:"9999",fontSize:"11px",background:"white",color:"black"});document.body.append(nativeStatus);
  const showNative=()=>{nativeStatus.textContent=`파일 저장 ${nativeAcknowledged}/${nativeSequence}${nativeError?" 오류: "+nativeError:""}`;};
  record=entry=>{
    const next=appendTrace(localStorage.getItem(TRACE_KEY),id,{...entry,at:Date.now()});
    localStorage.setItem(TRACE_KEY,JSON.stringify(next));
    out.textContent="T613-PERSISTED "+JSON.stringify(next);
    const current=next.runs[next.runs.length-1]!;
    status.textContent=`입력 확인 · 행 클릭 ${current.counts["source-pointerdown"]??0} · 드래그 ${current.counts["capture:dragstart"]??0} · 드롭 ${current.counts["capture:drop"]??0}`;
    const sequence=++nativeSequence;
    const packet=JSON.stringify({schemaVersion:1,runId:id,sequence,entry:{...entry,at:Date.now()}});showNative();
    nativeQueue=nativeQueue.then(async()=>{
      const {Call}=await import("@wailsio/runtime");
      const written=await Call.ByName("main.CaptureService.RecordT613Trace",packet);
      if(written!==new TextEncoder().encode(packet).length+1)throw Error("native trace byte count mismatch");
      nativeAcknowledged=sequence;nativeError="";showNative();
    }).catch(error=>{nativeError=String(error);showNative();});
  };
  const targetInfo=(event:MouseEvent|PointerEvent|DragEvent)=>{
    const element=event.target instanceof Element?event.target:null;
    const row=element?.closest<HTMLElement>("[data-t613-row-id]");
    return {trusted:event.isTrusted,target:element?.tagName,rowId:row?.getAttribute("data-t613-row-id")??"",rowDraggable:row?.draggable??false,targetKind:element?.closest("[data-t613-drop-target]")?"floating":element?.closest("[data-t613-builder-panel]")?"builder":"other",x:event.clientX,y:event.clientY,button:event.button,buttons:event.buttons,ctrl:event.ctrlKey,shift:event.shiftKey,alt:event.altKey,focused:document.hasFocus(),visibility:document.visibilityState,wailsDrag:element?getComputedStyle(element).getPropertyValue("--wails-draggable"):""};
  };
  let pointer:{id:number;rowId:string;type:string;x:number;y:number;at:number;moves:number;distance:number}|null=null;
  const point=(event:PointerEvent)=>{
    if(event.type==="pointermove"){
      if(pointer?.id===event.pointerId){pointer.moves++;pointer.distance=Math.max(pointer.distance,Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y));}
      return;
    }
    const info={...targetInfo(event),pointerType:event.pointerType,pointerId:event.pointerId};
    traceT613("capture:"+event.type,info);
    if(event.type==="pointerdown"){
      pointer={id:event.pointerId,rowId:info.rowId,type:event.pointerType,x:event.clientX,y:event.clientY,at:Date.now(),moves:0,distance:0};
      if(info.rowId.startsWith("t613-native-"))traceT613("source-pointerdown",info);
    }else if(pointer?.id===event.pointerId){traceT613("pointer-summary",{...pointer,endedBy:event.type,elapsedMs:Date.now()-pointer.at});pointer=null;}
  };
  const mouse=(event:MouseEvent)=>traceT613("capture:"+event.type,targetInfo(event));
  const focus=()=>traceT613("window:"+(document.hasFocus()?"focus":"blur"),{visibility:document.visibilityState});
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")traceT613("escape",{trusted:event.isTrusted});};
  const pointerNames=["pointerdown","pointermove","pointerup","pointercancel"] as const;
  const passive={capture:true,passive:true};
  pointerNames.forEach(name=>window.addEventListener(name,point,passive));
  window.addEventListener("mousedown",mouse,passive);window.addEventListener("mouseup",mouse,passive);
  window.addEventListener("focus",focus);window.addEventListener("blur",focus);window.addEventListener("keydown",escape,true);
  const capture=(event:DragEvent)=>{
    const data=event.type==="drop"?event.dataTransfer?.getData("application/x-archscope-http-request")??"":"";
    traceT613("capture:"+event.type,{...targetInfo(event),types:Array.from(event.dataTransfer?.types??[]),payloadCodeUnits:data.length,payloadUTF8Bytes:new TextEncoder().encode(data).length});
  };
  const bubble=(event:DragEvent)=>traceT613("bubble:"+event.type,{trusted:event.isTrusted,target:(event.target as Element).tagName,types:Array.from(event.dataTransfer?.types??[]),prevented:event.defaultPrevented,dropEffect:event.dataTransfer?.dropEffect});
  const names=["dragstart","dragenter","dragover","drop","dragend"] as const;
  names.forEach(name=>{window.addEventListener(name,capture,true);window.addEventListener(name,bubble);});
  traceT613("ready",{scope:"application-root",viewport:[innerWidth,innerHeight],focused:document.hasFocus()});
  return ()=>{names.forEach(name=>{window.removeEventListener(name,capture,true);window.removeEventListener(name,bubble);});pointerNames.forEach(name=>window.removeEventListener(name,point,true));window.removeEventListener("mousedown",mouse,true);window.removeEventListener("mouseup",mouse,true);window.removeEventListener("focus",focus);window.removeEventListener("blur",focus);window.removeEventListener("keydown",escape,true);record=undefined;out.remove();status.remove();nativeStatus.remove();};
}
export function traceT613Draft(method:string,url:string,headers:string,body:string,mode:string,partCount:number):void {
  const match=/^http:\/\/127\.0\.0\.1:1597\/echo\?case=(\d+)$/.exec(url);
  const index=match?Number(match[1]):-1;
  traceT613("draft",{method,urlMatchesFixture:!!match&&index>=0&&index<12,fixtureIndex:index,bodyCodeUnits:body.length,bodyUTF8Bytes:new TextEncoder().encode(body).length,bodyMatchesFixture:index>=0&&index<12&&body===`t613-original-request-${index}-한글`,headersMatchFixture:headers==="Content-Type: text/plain; charset=utf-8",mode,partCount});
}

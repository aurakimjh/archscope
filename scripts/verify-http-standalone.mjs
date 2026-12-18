// Native Windows controller/fixture acceptance. No dump-policy changes, CA
// installation, global proxy changes, browser cache deletion or external traffic.
import {spawn,execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rm,stat} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {createReport,setCase,assessReport} from './http-parity-report.mjs';
import {assessStandaloneFixture} from './lib/http-standalone-fixture.mjs';
const args=process.argv.slice(2);const options={};for(let i=0;i<args.length;i++){if(!['--exe','--out','--require-bodies'].includes(args[i]))throw new Error('unknown harness option');if(args[i]==='--require-bodies')options.bodies=true;else options[args[i].slice(2)]=args[++i]}
if(process.platform!=='win32')throw new Error('Native Windows execution required; use the report-contract tests on macOS');
if(!options.exe||!options.out)throw new Error('--exe and --out are required');
const exe=path.resolve(options.exe),root=path.resolve(options.out);await mkdir(root,{recursive:true});const run=path.join(root,`http-parity-${Date.now()}-${randomUUID()}`);await mkdir(run,{mode:0o700});
const descriptorPath=path.join(run,'.private-controller.json');const sourceCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();const binarySha256=createHash('sha256').update(await readFile(exe)).digest('hex');
let descriptor,child,origin,activeSession='',counter=0,report,childDiagnostic='';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const artifact=async(name,value)=>{const raw=JSON.stringify(value,null,2);await writeFile(path.join(run,name),raw,{mode:0o600});return createHash('sha256').update(raw).digest('hex')};
const control=async(command,params={})=>{
 if(!descriptor)throw new Error('controller not ready');const endpoint=new URL(descriptor.url);const body=JSON.stringify({id:`fixture-${++counter}`,command,params});
 return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:Number(endpoint.port),path:'/v1/control',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),Authorization:`Bearer ${descriptor.token}`},timeout:30000},response=>{const chunks=[];let size=0;response.on('data',chunk=>{size+=chunk.length;if(size>9*1024*1024){req.destroy(new Error('control result too large'));return};chunks.push(chunk)});response.on('error',reject);response.on('end',()=>{try{if(response.statusCode!==200)throw new Error('controller HTTP error');const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value.ok)throw new Error('controller command failed');resolve(value.result)}catch(error){reject(error)}})});req.on('error',reject);req.on('timeout',()=>req.destroy(new Error('control timeout')));req.end(body)});
};
const request=(proxy,target,method='GET',body='')=>new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port:Number(proxy.split(':').at(-1)),method,path:target,headers:{Host:new URL(target).host,'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)},timeout:10000},res=>{const chunks=[];res.on('data',data=>chunks.push(data));res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks).toString('utf8')}))});req.on('error',reject);req.on('timeout',()=>req.destroy(new Error('fixture timeout')));req.end(body)});
try{
 child=spawn(exe,['--automation-descriptor',descriptorPath],{stdio:['ignore','ignore','pipe'],windowsHide:false});let launchError;child.once('error',error=>launchError=error);
 child.stderr.on('data',chunk=>{childDiagnostic=(childDiagnostic+chunk.toString('utf8')).slice(-65536)});
 for(let i=0;i<80;i++){if(launchError)throw launchError;if(child.exitCode!==null)throw new Error('desktop exited before controller readiness');try{descriptor=JSON.parse(await readFile(descriptorPath,'utf8'));break}catch{};await delay(250)};if(!descriptor)throw new Error('controller readiness timeout');
 const endpoint=new URL(descriptor.url);if(endpoint.protocol!=='http:'||endpoint.hostname!=='127.0.0.1'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(/^[a-f0-9]{64}$/).test(descriptor.token)||descriptor.schemaVersion!==1||endpoint.pathname!=='/v1/control'||descriptor.pid!==child.pid)throw new Error('unexpected descriptor');
 // The controller starts before WebView2. Do not mistake backend readiness for
 // a desktop process that survives native window initialization.
 for(let i=0;i<60;i++){await delay(250);if(child.exitCode!==null)throw new Error('desktop exited during native startup interval')}
 const capabilities=await control('capabilities');report=createReport({platform:process.platform,sourceCommit,binarySha256,buildCommit:capabilities.buildCommit});
 const bodies=Boolean(options.bodies&&capabilities.contract.bodyCaptureAvailable);if(options.bodies&&!bodies)throw new Error('body preflight is unavailable; policy was not changed');
 const processes=await control('processes');const own=processes.find(item=>item.key.pid===process.pid&&item.key.startTime);if(!own)throw new Error('fixture process identity unavailable');await control('attach',{processes:[own.key]});
 origin=http.createServer((req,res)=>{if(req.url==='/redirect'){res.writeEarlyHints({link:'</fixture.css>; rel=preload'});res.writeHead(302,{Location:'/final'});res.end('fixture-redirect');return};const chunks=[];req.on('data',data=>chunks.push(data));req.on('end',()=>{res.writeHead(201,{'Content-Type':'application/json','Set-Cookie':['fixture=one; Path=/a; HttpOnly; SameSite=Lax','fixture=two; Path=/b; Secure']});res.end(JSON.stringify({marker:'fixture-response',received:Buffer.concat(chunks).toString('utf8')}))})});await new Promise(resolve=>origin.listen(0,'127.0.0.1',resolve));const target=`http://127.0.0.1:${origin.address().port}`;
 const started=await control('start',{listenAddress:'127.0.0.1:0',captureBodies:bodies});activeSession=started.sessionId;
 const replies=[await request(started.listenAddress,`${target}/redirect`),await request(started.listenAddress,`${target}/final?a=1&a=2`,'POST','x=one&x=two&marker=fixture-request')];
 await control('pause');await control('resume');const stopped=await control('stop');if(stopped.state==='finalized')activeSession='';
 const stats=await control('stats',{sessionId:started.sessionId});
 const page=await control('list',{sessionId:started.sessionId,limit:100});
 const fixtureCheck=assessStandaloneFixture({origin:target,replies,stopped,stats,page});
 report.fixtureCheck=fixtureCheck;await artifact('fixture-check.json',fixtureCheck);
 if(!fixtureCheck.passed)throw new Error(`fixture check failed: ${fixtureCheck.reason}`);
 const detail=[];for(const row of page.items)detail.push(await control('detail',{sessionId:started.sessionId,id:row.transaction.id}));
 const controlHash=await artifact('control-evidence.json',{sessionId:started.sessionId,transactions:detail.map(tx=>({id:tx.id,state:tx.state,statusCode:tx.statusCode,sequence:tx.sequence,process:tx.process?{key:tx.process.key,attribution:tx.process.attribution}:null,informational:(tx.informational??[]).map(item=>item.status)})),events:(await control('events')).items.map(item=>({kind:item.kind,sequence:item.sequence,sessionId:item.sessionId}))});
 setCase(report,'CONTROL-01','PASS','Authenticated commands and fixture exchange reads completed',[controlHash]);
 const confirmed=detail.every(tx=>tx.process?.key.pid===own.key.pid&&tx.process?.key.startTime===own.key.startTime&&tx.process?.attribution==='confirmed');setCase(report,'PROCESS-01',confirmed?'PASS':'FAIL','PID/start-time identity compared on every fixture exchange',[controlHash]);
 const redirect=detail.find(tx=>tx.statusCode===302),final=detail.find(tx=>tx.statusCode===201);const exchange=Boolean(redirect?.informational?.some(item=>item.status===103)&&redirect.redirectUrl&&final);setCase(report,'EXCHANGE-01',exchange?'PASS':'FAIL','103, redirect target and final response compared',[controlHash]);
 if(bodies){const retained=Boolean(final?.request.bodyPreview?.includes('fixture-request')&&final.response.bodyPreview?.includes('fixture-response')&&final.response.cookies?.length===2&&final.response.cookies.every(cookie=>cookie.attributes?.length));setCase(report,'BODY-01',retained?'PASS':'FAIL','Retained fixture markers and duplicate cookie attributes compared',[controlHash])}
 const destination=path.join(run,'fixture.httpsession');await control('save',{source:{sessionId:started.sessionId},destination,format:'session',scope:'all',selectedId:detail[0].id,ids:[]});const saved=JSON.parse(await readFile(destination,'utf8'));const opened=await control('open',{path:destination});const sessionHash=createHash('sha256').update(await readFile(destination)).digest('hex');const roundTrip=saved.transactions.length===2&&saved.selectedId===detail[0].id&&opened.selectedId===detail[0].id&&detail.every(tx=>saved.transactions.some(item=>item.id===tx.id));setCase(report,'SESSION-01',roundTrip?'PASS':'FAIL','Native stored IDs/selection compared after open',[sessionHash]);
} catch(error){await writeFile(path.join(run,'harness-diagnostic.txt'),`${error.stack??error}\n${childDiagnostic}`,{mode:0o600});if(!report)report=createReport({platform:process.platform,sourceCommit,binarySha256,buildCommit:'unknown'});report.runError='Native fixture harness did not complete; inspect the local run privately';const row=report.cases.find(item=>item.status==='UNVERIFIED'&&item.evidenceType==='automation');if(row)Object.assign(row,{status:'FAIL',reason:'Harness execution failed; no private error text exported'});process.exitCode=1;
}finally{
 if(activeSession&&descriptor){try{await control('stop',{sessionId:activeSession})}catch{}}
 if(origin)await new Promise(resolve=>origin.close(resolve));if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(5000)]);if(child.exitCode===null)child.kill('SIGKILL')}
 if(child?.exitCode!==null){try{const current=JSON.parse(await readFile(descriptorPath,'utf8'));if(current.pid===child.pid)await rm(descriptorPath)}catch{}}
 if(report){report.assessment=assessReport(report);await writeFile(path.join(run,'result.json'),JSON.stringify(report,null,2),{mode:0o600});console.log(JSON.stringify({status:report.assessment.status,passed:report.cases.filter(item=>item.status==='PASS').length,total:report.cases.length,nativeWindowVerified:false}));if(report.assessment.status==='FAIL')process.exitCode=1}
}

import pathlib,json,hashlib,subprocess,re,collections,datetime,shutil
root=pathlib.Path('C:/workspace/archscope');p=root/'.tmp/t613-pointer-route-20261220';old=root/'.tmp/t613-durable-drag-20261219';out=root/'docs/review/evidence/2026-12-20-builder-input-route'
read=lambda f:json.loads(f.read_text(encoding='utf-8-sig'))
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
git=lambda *a:subprocess.check_output(['git',*a],cwd=root).decode('utf8')
baseline='e948fd86112fd3153f6e3a190bd92f1437850f80';source='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1'
assert not git('diff',source,'--','apps/engine-native').strip()
for name in ['frontend/src/state/t613DurableTrace.ts','t613_native_trace.go']:
    assert not (root/'apps/engine-native/cmd/archscope-app'/name).exists()
for f in (root/'apps/engine-native/cmd/archscope-app/frontend/dist/assets').glob('*.js'):
    text=f.read_text(encoding='utf8');assert 'T613-PERSISTED' not in text and 'RecordT613Trace' not in text
assert all(x.startswith('docs/review/evidence/2026-12-20-builder-input-route/') for x in git('diff',baseline,'--name-only','--','docs/review/evidence').splitlines())
assert not git('diff',baseline,'--','scripts/verify-windows-import-memory.mjs','scripts/http-standalone-parity-contract.json').strip()
scope=read(out/'scope.json')
assert sha(root/'scripts/http-standalone-parity-contract.json')==scope['contractSha256']
assert sha(root/'scripts/verify-windows-import-memory.mjs')==scope['originalMemoryHarnessSha256']
contract=read(root/'scripts/http-standalone-parity-contract.json')
assert [c['id'] for c in contract['cases']]==scope['contractCaseIDs'] and len(contract['cases'])==16
assert sha(p/'source.httpsession')=='913cf42b7c72862a43ad12c2914936576a20f6194bbf1ca223220cbe684960bf'
fixture=read(p/'source.httpsession');assert len(fixture['transactions'])==12 and fixture['selectedId']=='t613-native-0'
for i,tx in enumerate(fixture['transactions']):
    for side in ['request','response']:assert tx[side]['bodyPreview']==f't613-original-{side}-{i}-한글'
prepared=read(old/'manual-prepared.json')['trace']['runs'][0]
recovered=next(r for r in read(old/'manual-recovered.json')['runs'] if r['id']==prepared['id'])
assert recovered==prepared and recovered['counts']=={'ready':1,'draft':1}
assert recovered['last']['method']=='GET' and recovered['last']['bodyUTF8Bytes']==0
a=read(p/'control-before-close.json')['runs'][0];b=next(r for r in read(p/'control-after-reopen.json')['runs'] if r['id']==a['id'])
assert b['records'][:len(a['records'])]==a['records'] and b['pinned']==a['pinned']
assert {k:b['counts'].get(k,0)-a['counts'].get(k,0) for k in b['counts'] if b['counts'].get(k,0)!=a['counts'].get(k,0)}=={'window:blur':1}
proof=read(out/'pointer-control.json');assert sha(p/'pointer-amd64.exe')==proof['binarySha256']
def lines(file):
    data=file.read_bytes();assert data.endswith(b'\n')
    return [json.loads(x) for x in data.split(b'\n') if x]
native=read(out/'native-file-control.json')
for case,binary,copy,expected in zip(native['cases'],['native-pointer-amd64.exe','native-pointer-final-amd64.exe'],['native-log-before-stop.jsonl','final-log-before-stop.jsonl'],[32,16],strict=True):
    file=p/case['profile']/'.private-native-trace.jsonl';packets=lines(file)
    assert len(packets)==expected and len({r['runId'] for r in packets})==1
    assert [r['sequence'] for r in packets]==list(range(1,expected+1))
    assert file.read_bytes().startswith((p/copy).read_bytes()) and sha(file)==case['nativeFileSha256']
    assert sha(p/binary)==case['binarySha256']
    pointer=next(r['entry'] for r in packets if r['entry']['kind']=='source-pointerdown')
    assert pointer['trusted'] and pointer['rowId']=='t613-native-0' and pointer['pointerType']=='mouse' and pointer['button']==0 and pointer['rowDraggable']
    assert not any(r['entry']['kind']=='capture:drop' for r in packets)
for f in (out/'harness').iterdir():
    if f.is_file() and (p/f.name).exists():assert sha(f)==sha(p/f.name),f.name
for name in ['observer.patch','native-observer.patch','final-observer.patch']:
    assert sha(out/name)==sha(p/name)
    subprocess.run(['git','apply','--check',str(out/name)],cwd=root,check=True,capture_output=True)
validation=read(out/'validation.json');checks=read(p/'checks.json')
assert all(c['exitCode']==0 for c in validation['checks']) and validation['productSourceCommit']==source
for published,actual in zip(validation['checks'],checks['checks'],strict=True):assert published['privateLogSha256']==sha(p/actual['log'])
assert validation['runtimeBuild']['buildCommit']=='e948fd86-native-pointer-final'
pending=read(out/'input-route-pending.json');packets=lines(p/'final-manual/.private-native-trace.jsonl')
assert pending['binarySha256']==sha(p/'native-pointer-final-amd64.exe')
assert len(packets)==pending['nativeEntriesAtPreparation']==10
assert not any(r['entry']['kind'] in ['source-pointerdown','capture:dragstart','capture:drop','load-start'] for r in packets)
cleanup=read(out/'cleanup.json');assert cleanup['completedKnownIdentitiesChecked']==49 and cleanup['completedKnownIdentitiesRemaining']==cleanup['allArchScopeCurrentUserRootCount']==0
assert cleanup['retainedKnownIdentities']==7 and cleanup['userTrustRecordAbsent'] and cleanup['recoveryJournalAbsent'] and not cleanup['captureCAProxyOrSecurityChanged']
def states(text):
    result={}
    for line in text.splitlines():
        if not line.startswith('|'):continue
        cells=[c.strip().strip('`') for c in line.split('|')];tasks=[c for c in cells if re.fullmatch(r'T-\d+',c)];values=[c for c in cells if c in ['DONE','REVIEW','PENDING','TODO']]
        if tasks and values:result[tasks[0]]=values[0]
    return result
after=states((root/'work_status.md').read_text(encoding='utf8'));assert states(git('show',f'{baseline}:work_status.md'))==after and len(after)==251 and after['T-613']=='PENDING'
receipt={'schemaVersion':1,'verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baselineCommit':baseline,'productSourceCommit':source,'productSourceUnchanged':True,'diagnosticSourceAndBundleRestored':True,'recoveredRunEqualsPreparedExactly':True,'pointerPrefixAndPinsPreservedWithOneCloseBlur':True,'nativeSyncedFilesContiguousAndPreserved':[32,16],'source12RowsAnd24BodiesUnchanged':True,'priorEvidenceAndOriginalMemoryHarnessUnchanged':True,'criteriaAndConditionsUnchanged':True,'taskStatesUnchanged':True,'taskCounts':dict(collections.Counter(after.values())),'T613':'PENDING','fullNativeDrag':'INCONCLUSIVE','inputSurfaceClarificationRequired':True,'pushDeferredUntilFinalVerification':True,'independentFullAcceptanceClaimed':False}
(out/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8',newline='\n')
shutil.copyfile(p/'audit.py',out/'harness/audit.py')
manifest={str(f.relative_to(out)).replace('\\','/'):sha(f) for f in sorted(out.rglob('*')) if f.is_file() and f.name!='artifact-sha256.json'}
(out/'artifact-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
for f in out.rglob('*.json'):read(f)
for f in out.rglob('README.md'):
    for name in re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf8')):
        if not name.startswith(('https:','http:','#')):assert (f.parent/name).exists(),name
print(json.dumps({'audit':'PASS','artifacts':len(manifest),'taskCounts':receipt['taskCounts'],'fullNativeDrag':'INCONCLUSIVE','push':'DEFERRED'}))

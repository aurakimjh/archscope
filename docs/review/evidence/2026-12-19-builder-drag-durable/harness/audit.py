import pathlib,json,hashlib,subprocess,re,collections,datetime
root=pathlib.Path('C:/workspace/archscope');p=root/'.tmp/t613-durable-drag-20261219';out=root/'docs/review/evidence/2026-12-19-builder-drag-durable'
read=lambda f:json.loads(f.read_text(encoding='utf-8-sig'))
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
git=lambda *a:subprocess.check_output(['git',*a],cwd=root).decode('utf8')
baseline='f3648ed5ad0df3c656173b634ced97537cfa5439';source='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1'
assert not git('diff',source,'--','apps/engine-native').strip()
assert not (root/'apps/engine-native/cmd/archscope-app/frontend/src/state/t613DurableTrace.ts').exists()
assert all(x.startswith('docs/review/evidence/2026-12-19-builder-drag-durable/') for x in git('diff',baseline,'--name-only','--','docs/review/evidence').splitlines())
assert not git('diff',baseline,'--','scripts/verify-windows-import-memory.mjs','scripts/http-standalone-parity-contract.json').strip()
for f in (root/'apps/engine-native/cmd/archscope-app/frontend/dist/assets').glob('*.js'):assert 'T613-PERSISTED' not in f.read_text(encoding='utf8')
assert sha(p/'source.httpsession')=='913cf42b7c72862a43ad12c2914936576a20f6194bbf1ca223220cbe684960bf'
fixture=read(p/'source.httpsession');assert len(fixture['transactions'])==12 and fixture['selectedId']=='t613-native-0'
for i,tx in enumerate(fixture['transactions']):
    for side in ['request','response']:assert tx[side]['bodyPreview']==f't613-original-{side}-{i}-한글'
proof=read(out/'persistence-verification.json');a=read(p/'persistence-before-close.json');b=read(p/'persistence-after-reopen.json');saved=a['runs'][0]
assert [r for r in b['runs'] if r['id']==saved['id']]==[saved] and len(b['runs'])==2
assert saved['last']==proof['controlExplicitCopy']['draft'] and saved['last']['bodyMatchesFixture'] and saved['last']['headersMatchFixture'] and saved['last']['bodyUTF8Bytes']==30
assert saved['counts']['load-done']==saved['counts']['load-start']==1 and saved['counts'].get('capture:drop',0)==saved['counts'].get('capture:dragover',0)==0
assert proof['beforeSnapshotSha256']==sha(p/'persistence-before-close.json') and proof['afterSnapshotSha256']==sha(p/'persistence-after-reopen.json')
assert proof['diagnosticBinarySha256']==sha(p/'durable-amd64.exe') and proof['unitChecks']['exitCode']==0
for name in ['t613DurableTrace.ts','test-trace.mjs','run-native.mjs','build.ps1','snapshot.ps1','validate.ps1','cleanup-check.ps1']:assert sha(p/name)==sha(out/'harness'/name)
assert proof['unitChecks']['helperSha256']==sha(out/'harness/t613DurableTrace.ts') and proof['unitChecks']['testSha256']==sha(out/'harness/test-trace.mjs')
subprocess.run(['git','apply','--check',str(out/'observer.patch')],cwd=root,check=True,capture_output=True)
validation=read(out/'validation.json');assert validation['productSourceCommit']==source and all(c['exitCode']==0 for c in validation['checks'])
manual=read(out/'manual-pending.json');prepared=read(p/'manual-prepared.json')
assert manual['observedCountersAtLastReadback']==prepared['trace']['runs'][0]['counts']=={'ready':1,'draft':1}
assert manual['physicalDropVerdict']=='PENDING' and manual['fullNativeDrag']=='INCONCLUSIVE' and manual['pushDeferredUntilFinalVerification']
cleanup=read(out/'cleanup.json');assert cleanup['completedKnownOwnedIdentitiesChecked']==21 and cleanup['completedKnownOwnedIdentitiesRemaining']==cleanup['allArchScopeCurrentUserRootCount']==0
assert cleanup['retainedCaseOwnedIdentities']==7 and cleanup['manualDurableWindowRetained'] and cleanup['userTrustRecordAbsent'] and cleanup['recoveryJournalAbsent'] and not cleanup['captureCAProxyOrSecurityChanged']
inventory=read(out/'remaining.json');contract=read(root/'scripts/http-standalone-parity-contract.json')
assert inventory['contractSha256']==sha(root/'scripts/http-standalone-parity-contract.json')=='036e9103d1e0ec2cece5ebbcdbf6f0206e639b6658f4bf8cced4d694b4dc9980'
for case,original in zip(inventory['cases'],contract['cases'],strict=True):assert all(case[k]==v for k,v in original.items()) and case['overallStatus']=='PARTIAL'
def states(text):
    result={}
    for line in text.splitlines():
        if not line.startswith('|'):continue
        cells=[c.strip().strip('`') for c in line.split('|')];tasks=[c for c in cells if re.fullmatch(r'T-\d+',c)];values=[c for c in cells if c in ['DONE','REVIEW','PENDING','TODO']]
        if tasks and values:result[tasks[0]]=values[0]
    return result
after=states((root/'work_status.md').read_text(encoding='utf8'));assert states(git('show',f'{baseline}:work_status.md'))==after and len(after)==251 and after['T-613']=='PENDING'
links=[]
for f in [out/'README.md']:
    for name in re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf8')):
        if not name.startswith(('https:','http:','#')):links.append(f.parent/name)
receipt={'schemaVersion':1,'verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baselineCommit':baseline,'productSourceCommit':source,'productSourceUnchanged':True,'diagnosticSourceAndBundleRestored':True,'nativeExactPreviousRunPreservedAcrossCloseAndNewProcess':True,'explicitCopyControlFullFixtureBodyMatches':True,'source12RowsAndAll24BodiesUnchanged':True,'priorEvidenceAndOriginalMemoryHarnessUnchanged':True,'criteriaAndConditionsUnchanged':True,'taskStatesUnchanged':True,'taskCounts':dict(collections.Counter(after.values())),'T613':'PENDING','physicalDrop':'PENDING','fullNativeDrag':'INCONCLUSIVE','manualDurableWindowRetained':True,'pushDeferredUntilFinalVerification':True,'independentFullAcceptanceClaimed':False,'localLinksChecked':len(links)}
(out/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8',newline='\n')
for f in out.rglob('*.json'):read(f)
manifest={str(f.relative_to(out)).replace('\\','/'):sha(f) for f in sorted(out.rglob('*')) if f.is_file() and f.name!='artifact-sha256.json'}
(out/'artifact-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
for f in links:assert f.exists(),str(f)
print(json.dumps({'persistence':'PASS','productUnchanged':True,'physicalDrop':'PENDING','artifacts':len(manifest),'taskCounts':receipt['taskCounts'],'push':'DEFERRED'}))

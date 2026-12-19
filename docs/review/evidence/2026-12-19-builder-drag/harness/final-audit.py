import pathlib,json,hashlib,subprocess,collections,re,datetime
root=pathlib.Path('C:/workspace/archscope');p=root/'.tmp/t613-builder-drag-20261219';out=root/'docs/review/evidence/2026-12-19-builder-drag'
read=lambda f:json.loads(f.read_text(encoding='utf-8-sig'))
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
git=lambda *args:subprocess.check_output(['git',*args],cwd=root).decode('utf8')
source='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1';baseline='6259044199d9a6a8d0fb518f485ae8e5c719d611'
assert not git('diff',source,'--','apps/engine-native').strip()
expected='apps/engine-native/cmd/archscope-app/frontend/src/components/HttpRequestBuilder.tsx'
assert git('diff',baseline,'--name-only','--','apps/engine-native').splitlines()==[expected]
assert all(name.startswith('docs/review/evidence/2026-12-19-builder-drag/') for name in git('diff',baseline,'--name-only','--','docs/review/evidence').splitlines())
assert not git('diff',baseline,'--','scripts/verify-windows-import-memory.mjs','scripts/http-standalone-parity-contract.json').strip()
old=git('show',f'{baseline}:{expected}');current=(root/expected).read_text(encoding='utf8')
for start,end in [('  const load =','  const loadRef'),('  const drop =','  const send ='),('  const send =','  const chooseFile =')]:
    assert old[old.index(start):old.index(end)]==current[current.index(start):current.index(end)]
assert 'createPortal(' in current and 'T613 native drag trace' not in current and 'useLayoutEffect' not in current
assert not any('T613 native drag trace' in f.read_text(encoding='utf8') or 'T613 native layout probe' in f.read_text(encoding='utf8') for f in (root/'apps/engine-native/cmd/archscope-app/frontend/dist/assets').glob('*.js'))
fixture=read(p/'source.httpsession');assert len(fixture['transactions'])==12 and fixture['selectedId']=='t613-native-0'
assert sha(p/'source.httpsession')==sha(root/'.tmp/t613-windows-20261219/amd64/native-builder.httpsession')=='913cf42b7c72862a43ad12c2914936576a20f6194bbf1ca223220cbe684960bf'
for i,tx in enumerate(fixture['transactions']):
    for side in ['request','response']:assert tx[side]['bodyPreview']==f't613-original-{side}-{i}-한글'
copy=read(out/'native-production-copy.json');checks=read(out/'validation.json');layout=read(out/'native-layout-comparison.json');manual=read(out/'manual-comparison.json');events=read(out/'native-event-diagnosis.json')
assert copy['productSourceCommit']==checks['productSourceCommit']==source and copy['fixtureSha256']==layout['fixtureSha256']==manual['correctedCandidateSetup']['fixtureSha256']==sha(p/'source.httpsession')
for case in copy['cases']:
    arch=case['arch'];binary=p/f'production-{arch}.exe'
    assert case['binarySha256']==checks['productionBinaries'][arch]==sha(binary) and case['buildCommit']==source
    info=subprocess.check_output(['go','version','-m',str(binary)],cwd=root).decode('utf8')
    assert 'GOARCH='+arch in info and 'GOOS=windows' in info
    runtime=read(p/f'metadata-{arch}/build-readback.json')
    assert runtime['buildCommit']==source and runtime['binarySha256']==sha(binary)
    assert checks['runtimeBuildReadback'][arch]==runtime
    assert all(case['nativeObservations'].values()) and not case['explicitSendPerformed']
assert not layout['baseline']['centreHitIsTarget'] and layout['baseline']['hiddenDetailsAncestor'] and not layout['baseline']['targetInBody']
assert layout['portal']['centreHitIsTarget'] and not layout['portal']['hiddenDetailsAncestor'] and layout['portal']['targetInBody']
assert layout['doesNotEstablishCompletedDropOrDraft'] and layout['probeNotRetainedInProduct']
assert layout['baseline']['binarySha256']==sha(p/'layout-baseline-amd64.exe') and layout['portal']['binarySha256']==sha(p/'layout-portal-amd64.exe')
assert events['diagnosticBinarySha256']==sha(p/'trace-baseline-amd64.exe') and not events['dragoverObserved'] and not events['dropObserved']
assert manual['candidatePhysicalComparison']=='PENDING' and manual['fullDragAcceptance']=='INCONCLUSIVE'
assert manual['correctedCandidateSetup']['binarySha256']==sha(p/'trace-portal-named-amd64.exe')
assert all(c['exitCode']==0 for c in checks['checks'])
for a in ['build.ps1','launch-window.mjs','stop-window.ps1','layout-probe.py','validate.ps1','final-cleanup.ps1','verify-build.mjs']:assert sha(p/a)==sha(out/'harness'/a)
inventory=read(out/'remaining.json');contract=read(root/'scripts/http-standalone-parity-contract.json')
assert inventory['contractSha256']==sha(root/'scripts/http-standalone-parity-contract.json')=='036e9103d1e0ec2cece5ebbcdbf6f0206e639b6658f4bf8cced4d694b4dc9980'
for case,original in zip(inventory['cases'],contract['cases'],strict=True):assert all(case[k]==v for k,v in original.items()) and case['overallStatus']=='PARTIAL'
assert len(inventory['cases'])==16 and inventory['criteriaAndConditionsUnchanged'] and inventory['T613']=='PENDING'
def states(text):
    result={}
    for line in text.splitlines():
        if not line.startswith('|'):continue
        cells=[c.strip().strip('`') for c in line.split('|')]
        tasks=[c for c in cells if re.fullmatch(r'T-\d+',c)];values=[c for c in cells if c in ['DONE','REVIEW','PENDING','TODO']]
        if tasks and values:result[tasks[0]]=values[0]
    return result
before=states(git('show',f'{baseline}:work_status.md'));after=states((root/'work_status.md').read_text(encoding='utf8'))
assert before==after and len(after)==251 and after['T-613']=='PENDING'
cleanup=read(out/'final-cleanup.json')
assert cleanup['stoppedCaseOwnedIdentitiesChecked']>=37 and len(cleanup['stoppedCases'])==7 and cleanup['stoppedCaseOwnedProcessesRemaining']==cleanup['allArchScopeCurrentUserRootCount']==0
assert cleanup['manualComparisonWindowRetained'] and cleanup['retainedCaseOwnedIdentities']==7
assert cleanup['userTrustRecordAbsent'] and cleanup['recoveryJournalAbsent'] and not cleanup['captureCAProxyOrSecurityChanged']
for f in out.rglob('*.json'):read(f)
targets=[]
for f in [out/'README.md',out/'harness/README.md']:
    for target in re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf8')):
        if target.startswith(('http:','https:','#')):continue
        targets.append(pathlib.Path(target) if re.match(r'^[A-Za-z]:/',target) else f.parent/target)
receipt={'schemaVersion':1,'verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baselineCommit':baseline,'productSourceCommit':source,'onlyProductFileChanged':expected,'loadDropAndSendHandlerBodiesUnchanged':True,'diagnosticsAbsentFromProductAndRestoredFrontendBundle':True,'productionBuildMetadataAndHashesVerified':True,'source12RowsAll24FullBodiesUnchanged':True,'closedTargetPlacementCorrection':'PASS scoped native hit-test comparison','amd64And386ProductionCopyControls':'PASS','physicalCorrectedTargetDrop':'PENDING','fullNativeDrag':'INCONCLUSIVE','originalContractMemoryHarnessAndPriorEvidenceUnchanged':True,'criteriaAndConditionsUnchanged':True,'independentFullAcceptanceClaimed':False,'taskStatesUnchanged':True,'taskCounts':dict(collections.Counter(after.values())),'T613':'PENDING','localLinksChecked':len(targets),'completedCaseCleanupVerified':True,'manualComparisonWindowRetained':True}
(out/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8',newline='\n')
manifest={str(f.relative_to(out)).replace('\\','/'):sha(f) for f in sorted(out.rglob('*')) if f.is_file() and f.name!='artifact-sha256.json'}
(out/'artifact-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
for target in targets:assert target.exists(),str(target)
print(json.dumps({'product':source,'scopedLayoutAndCopyChecks':'PASS','fullDrag':'INCONCLUSIVE','artifacts':len(manifest),'taskCounts':receipt['taskCounts'],'stoppedOwnedRemaining':0,'manualWindowRetained':True}))

import pathlib,json,hashlib,subprocess,collections,re,datetime,urllib.parse,base64
root=pathlib.Path('C:/workspace/archscope');private=root/'.tmp/t613-windows-20261219';public=root/'docs/review/evidence/2026-12-19-t613-continuation'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
git=lambda *a:subprocess.check_output(['git',*a],cwd=root).decode('utf8')
baseline='7867187fd2590386b755ce3ff8a397095631b1b0';source='55b607a8d71f1433ee91382d66e13891b9683f80'
protocol=read(root/'docs/review/evidence/2026-12-19-memory-fetch/memory-protocol.json')
inventory=read(public/'remaining.json');contract=root/'scripts/http-standalone-parity-contract.json'
assert inventory['contractSha256']==sha(contract)=='036e9103d1e0ec2cece5ebbcdbf6f0206e639b6658f4bf8cced4d694b4dc9980'
assert inventory['baselineCommit']==baseline and inventory['criteriaAndConditionsUnchanged']
for c,original in zip(inventory['cases'],read(contract)['cases'],strict=True):
    assert all(c[k]==v for k,v in original.items()) and c['overallStatus']=='PARTIAL'
assert len(inventory['cases'])==16 and inventory['T613']=='PENDING'
assert not git('diff',source,'--','apps/engine-native').strip()
changed=git('diff',baseline,'--name-only','--','docs/review/evidence').splitlines()
assert all(p.startswith('docs/review/evidence/2026-12-19-t613-continuation/') for p in changed)
assert not git('diff',baseline,'--','scripts/http-standalone-parity-contract.json','scripts/verify-windows-import-memory.mjs').strip()
cases=[]
for arch in ['amd64','386']:
    folder=private/arch;ready=read(folder/'ready.json');builder=read(public/f'builder-native-{arch}.json');content=read(public/f'content-native-{arch}.json')
    assert ready['productSourceCommit']==builder['productSourceCommit']==content['productSourceCommit']==protocol['sourceCommit']==source
    assert ready['binarySha256']==builder['binarySha256']==content['binarySha256']==protocol['binaries'][arch]==sha(private/f'archscope-{arch}.exe')
    assert sha(pathlib.Path(ready['fixture']))==ready['fixtureSha256']==builder['fixtureSha256']
    assert sha(pathlib.Path(ready['upload']))==ready['uploadSha256']==builder['serverReadback']['fileSha256']
    assert pathlib.Path(ready['upload']).stat().st_size==ready['uploadBytes']==builder['serverReadback']['fileBytes']==65571
    original=read(pathlib.Path(ready['fixture']));assert len(original['transactions'])==12 and original['selectedId']=='t613-native-0'
    for i,tx in enumerate(original['transactions']):
        assert tx['request']['bodyPreview']==f't613-original-request-{i}-한글' and tx['response']['bodyPreview']==f't613-original-response-{i}-한글'
    requests=read(folder/'.private-requests.json')
    raw=[r for r in requests if r['url']=='/echo?case=raw-edited'];assert len(raw)==1 and base64.b64decode(raw[0]['bodyBase64']).decode('utf8')=='t613-edited-raw-한글-😀'
    redirects=[r for r in requests if r['url']=='/redirect?case=manual'];assert len(redirects)==1 and not any(r['url'].startswith('/final') for r in requests)
    form=[r for r in requests if r['url']=='/form?case=converted'];assert len(form)==1 and form[0]['completed']
    assert urllib.parse.parse_qsl(base64.b64decode(form[0]['bodyBase64']).decode('utf8'),keep_blank_values=True)==[('label','t613-multipart-한글-😀'),('upload','converted + 한글 & =')]
    assert form[0]['headers']['content-type']=='application/x-www-form-urlencoded'
    parsed=json.loads(subprocess.check_output(['python',str(public/'harness/readback-builder.py'),arch],cwd=root))
    assert parsed==builder['serverReadback']
    assert all(builder['nativeObservations'].values()) and builder['drag']['status']=='INCONCLUSIVE'
    if arch=='386':
        assert len([r for r in requests if r['url']=='/slow?case=cancel'])==2
        assert 'TIMEOUT' in builder['cancelAttempts']['firstAttempt'] and 'Native Cancel' in builder['cancelAttempts']['secondAttempt']
    expected=read(folder/'content-expected.json');opened=read(folder/'content-open.json')
    assert sha(pathlib.Path(expected['path']))==expected['fixtureSha256']==opened['fixtureSha256']==content['fixtureSha256']
    assert opened['rows']==7 and opened['selectedId']=='t613-content-html'
    assert len(content['cases'])==7 and all(c['status']=='PASS' for c in content['cases'])
    assert content['HTMLScriptResourceFormRequests']==0 and not any('/should-not-' in r['url'] for r in requests)
    cases.append({'arch':arch,'nativeBuilderSelectedSlices':'PASS','nativeContentCasesPass':7,'drag':'INCONCLUSIVE','sourceAndUploadUnchanged':True,'independentMIMEAndFormReadback':'PASS'})
assert read(public/'drag-comparison.json')['status']=='INCONCLUSIVE'
def states(text):
    result={}
    for line in text.splitlines():
        if not line.startswith('|'):continue
        cells=[c.strip().strip('`') for c in line.split('|')]
        tasks=[c for c in cells if re.fullmatch(r'T-\d+',c)]
        values=[c for c in cells if c in ['DONE','REVIEW','PENDING','TODO']]
        if tasks and values:result[tasks[0]]=values[0]
    return result
before=states(git('show',f'{baseline}:work_status.md'));after=states((root/'work_status.md').read_text(encoding='utf8'))
assert before==after and len(after)==251 and after['T-613']=='PENDING'
cleanup=read(public/'final-cleanup.json')
assert cleanup['caseOwnedIdentitiesChecked']==23 and cleanup['ownedProcessesRemaining']==cleanup['allArchScopeCurrentUserRootCount']==0
assert cleanup['userTrustRecordAbsent'] and cleanup['recoveryJournalAbsent'] and not cleanup['securitySettingsChangedByThisCheck']
validation=read(public/'validation.json');assert all(c['exitCode']==0 for c in validation['checks'])
for name in ['native-fixture.mjs','launch-window.mjs','readback-builder.py','content-fixture.py','open-content.mjs','stop-window.ps1','publish-builder.py','publish-content.py','final-cleanup.ps1']:
    assert sha(private/name)==sha(public/'harness'/name)
for p in public.rglob('*.json'):read(p)
links=0;linkTargets=[]
for p in [public/'README.md',public/'harness/README.md']:
    for target in re.findall(r'\]\(([^)]+)\)',p.read_text(encoding='utf8')):
        if target.startswith(('http:','https:','#')):continue
        dest=pathlib.Path(target) if re.match(r'^[A-Za-z]:/',target) else p.parent/target
        linkTargets.append(dest)
        links+=1
receipt={'schemaVersion':1,'verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baselineCommit':baseline,'productSourceCommit':source,'contractSha256':sha(contract),'cases':cases,'priorEvidenceAndOriginalMemoryHarnessUnchanged':True,'criteriaAndConditionsUnchanged':True,'candidateReverted':True,'productSourceUnchanged':True,'manualNativeObservationsAreProducerEvidence':True,'independentFullAcceptanceClaimed':False,'taskStatesUnchanged':True,'taskCounts':dict(collections.Counter(after.values())),'T613':'PENDING','localLinksChecked':links,'cleanupPassed':True}
(public/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8',newline='\n')
manifest={str(p.relative_to(public)).replace('\\','/'):sha(p) for p in sorted(public.rglob('*')) if p.is_file() and p.name!='artifact-sha256.json'}
(public/'artifact-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
for dest in linkTargets:assert dest.exists(),str(dest)
print(json.dumps({'cases':cases,'artifacts':len(manifest),'localLinks':links,'taskCounts':receipt['taskCounts'],'cleanup':'PASS'}))

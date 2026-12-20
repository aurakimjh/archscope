import pathlib,json,hashlib,collections,subprocess,datetime,re
root=pathlib.Path('C:/workspace/archscope');out=root/'docs/review/evidence/2026-12-20-builder-input-route';private=root/'.tmp/t613-pointer-route-20261220'
base='09dd7d070bf1e54c3ea8362eff3756725bfa49de';source='2fbe8eeeab9292c24bc54a7a94b4a5da955114c1'
git=lambda *a:subprocess.check_output(['git',*a],cwd=root).decode('utf8')
sha=lambda b:hashlib.sha256(b).hexdigest()
data=(private/'final-manual/.private-native-trace.jsonl').read_bytes();assert data.endswith(b'\n')
packets=[json.loads(line) for line in data.split(b'\n') if line]
assert len({r['runId'] for r in packets})==1 and [r['sequence'] for r in packets]==list(range(1,len(packets)+1))
counts=collections.Counter(r['entry']['kind'] for r in packets)
assert not any(counts[k] for k in ['source-pointerdown','capture:dragstart','capture:drop','load-start'])
draft=next(r['entry'] for r in reversed(packets) if r['entry']['kind']=='draft')
assert draft['method']=='GET' and draft['bodyUTF8Bytes']==0 and not draft['urlMatchesFixture']
assert not git('diff',source,'--','apps/engine-native').strip()
def states(text):
    result={}
    for line in text.splitlines():
        cells=[c.strip().strip('`') for c in line.split('|')];tasks=[c for c in cells if re.fullmatch(r'T-\d+',c)];values=[c for c in cells if c in ['DONE','REVIEW','PENDING','TODO']]
        if tasks and values:result[tasks[0]]=values[0]
    return result
assert states(git('show',base+':work_status.md'))==states((root/'work_status.md').read_text(encoding='utf8'))
paths=['apps/engine-native/cmd/archscope-app/frontend/src/components/HttpRequestBuilder.tsx','apps/engine-native/cmd/archscope-app/frontend/src/components/HttpAnalyzerView.tsx','apps/engine-native/cmd/archscope-app/frontend/src/components/DropZone.tsx','apps/engine-native/cmd/archscope-app/frontend/src/hooks/useSortableTables.ts','apps/engine-native/cmd/archscope-app/main.go']
receipt={'schemaVersion':1,'observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baselineCommit':base,'userConfirmedInput':{'surface':'actual Windows ArchScope application','device':'physical mouse','source':'user message in this turn','appliesTo':'reported earlier durable-window gesture; not a new final-manual gesture'},'currentWindow':{'title':'ArchScope T613 native input route','profile':'final-manual','run':'run-01','nativeFileEntries':len(packets),'contiguousSequences':True,'nativeFileSha256':sha(data),'counts':dict(counts),'lastRecordedDraft':draft,'UIReadback':'row-input 0, drag 0, drop 0; synced file 16/16 at the observed UI state','automatedSourceInputThisTurn':False},'sourceReview':{'filesSha256':{name:sha((root/name).read_bytes()) for name in paths},'findings':['Source row is draggable and sets the custom Builder MIME in its dragstart handler.','Builder installs dragstart, dragend and drop listeners and portals its floating target to document.body.','Window-level file DropZone handlers ignore events without Files type.','Sortable-table hook registers click/keydown on headers and does not cancel source-row pointerdown/dragstart.','Installed native Windows host leaves WebView2 internal HTML drag-and-drop enabled; EnableFileDrop controls the file path, not a proven cause here.'],'interpretation':'No new product cause confirmed by source review. The previous Builder-scoped event absence cannot disprove the reported real mouse gesture.'},'nextGate':'Await one physical gesture in the currently observed application-root/native-file profile, preserving the same first POST row and one-second hover/drop condition. Read native file before altering or reopening it.','productSourceCommit':source,'productBehaviorChanged':False,'criteriaAndConditionsUnchanged':True,'T613':'PENDING','fullNativeDrag':'INCONCLUSIVE','pushDeferredUntilFinalVerification':True}
(out/'local-mouse-followup.json').write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+'\n',encoding='utf8',newline='\n')
manifest={str(f.relative_to(out)).replace('\\','/'):sha(f.read_bytes()) for f in sorted(out.rglob('*')) if f.is_file() and f.name!='artifact-sha256.json'}
(out/'artifact-sha256.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
print(json.dumps({'counts':dict(counts),'sourceUnchanged':True,'criterion':'one-second physical drop still pending','artifacts':len(manifest)}))

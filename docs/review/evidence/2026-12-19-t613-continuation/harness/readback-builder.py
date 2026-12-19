import pathlib,json,base64,hashlib,email.parser,email.policy,sys
root=pathlib.Path('C:/workspace/archscope/.tmp/t613-windows-20261219')/sys.argv[1]
r=json.loads((root/'.private-requests.json').read_text(encoding='utf8'));ready=json.loads((root/'ready.json').read_text())
uploads=[x for x in r if x['url']=='/upload?case=multipart'];assert len(uploads)==1
x=uploads[0];raw=base64.b64decode(x['bodyBase64']);ct=x['headers']['content-type'];assert ct.startswith('multipart/form-data; boundary=')
message=email.parser.BytesParser(policy=email.policy.default).parsebytes(('Content-Type: '+ct+'\r\nMIME-Version: 1.0\r\n\r\n').encode()+raw)
parts=list(message.iter_parts());assert len(parts)==2
assert parts[0].get_param('name',header='content-disposition')=='label'
assert parts[0].get_payload(decode=True).decode('utf8')=='t613-multipart-한글-😀'
file=parts[1];payload=file.get_payload(decode=True)
assert file.get_param('name',header='content-disposition')=='upload'
assert file.get_filename()=='t613-한글.bin'
assert len(payload)==ready['uploadBytes']==65571
assert hashlib.sha256(payload).hexdigest()==ready['uploadSha256']
assert payload==pathlib.Path(ready['upload']).read_bytes()
assert hashlib.sha256(pathlib.Path(ready['fixture']).read_bytes()).hexdigest()==ready['fixtureSha256']
receipt={'arch':sys.argv[1],'multipartRequestReceivedOnce':True,'textFieldUTF8Exact':True,'fileFieldNameExact':True,'filenameUnicodeAndBasenameExact':True,'fileBytes':len(payload),'fileSha256':hashlib.sha256(payload).hexdigest(),'fileBytesExact':True,'sourceFileUnchanged':True,'HTTPCompleted':x['completed'],'noAutomaticRedirect':not any(y['url'].startswith('/final') for y in r),'cancelledConnectionClosed':any(y['url']=='/slow?case=cancel' and y['cancelled'] and not y['completed'] for y in r)}
(root/'builder-readback.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8')
print(json.dumps(receipt))

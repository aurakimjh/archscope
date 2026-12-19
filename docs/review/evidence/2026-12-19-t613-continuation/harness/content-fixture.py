import pathlib,json,sys,base64,zlib,struct,copy,hashlib
p=pathlib.Path('C:/workspace/archscope/.tmp/t613-windows-20261219')/sys.argv[1];q=json.loads((p/'ready.json').read_text());doc=json.loads(pathlib.Path(q['fixture']).read_text(encoding='utf8'));seed=doc['transactions'][0]
def chunk(kind,data):return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',64,32,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+bytes([220,30,70])*64)*32))+chunk(b'IEND',b'')
html='<p><b>t613 inert HTML 한글</b></p><script>fetch("'+q['target']+'/should-not-run")</script><img src="'+q['target']+'/should-not-load"><form action="'+q['target']+'/should-not-submit"><input value="inert"></form>'
rows=[]
for i,(name,mime,body) in enumerate([('html','text/html; charset=utf-8',html),('raster','image/png',''),('invalid-raster','image/png',''),('text','text/plain; charset=utf-8','가A'),('json','application/json','{"marker":"t613-json","note":"한글","values":[1,2,3]}'),('invalid-json','application/json','{"broken":'),('limited-html','text/html; charset=utf-8','<p>t613 limited HTML</p>'+'x'*65537)]):
    tx=copy.deepcopy(seed);tx['id']='t613-content-'+name;tx['sequence']=i+1;tx['method']='GET';tx['url']=q['target']+'/content/'+name;tx['path']='/content/'+name;tx['query']='';tx['request']['bodyPreview']='';tx['request']['bodyStorage']='omitted';tx['request']['headers']=[]
    msg=tx['response'];msg['contentType']=mime;msg['bodyPreview']=body;msg['bodyStorage']='inline';size=len(body.encode('utf8'));msg['headers']=[{'name':'Content-Type','value':mime}]
    for key in ['bodySize','bodyDecoded','transferSize']:msg[key]=size
    msg.pop('imagePreview',None)
    if name in ['raster','invalid-raster']:
        msg['bodySize']=msg['bodyDecoded']=msg['transferSize']=len(png)
        msg['imagePreview']={'mime':'image/png','base64':base64.b64encode(png if name=='raster' else b'invalid-png').decode(),'width':64,'height':32}
    rows.append(tx)
doc['transactions']=rows;doc['selectedId']=rows[0]['id'];dest=p/'native-content.httpsession';dest.write_text(json.dumps(doc,ensure_ascii=False),encoding='utf8',newline='\n')
(p/'content-expected.json').write_text(json.dumps({'fixtureSha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'rows':7,'rasterPNGBytes':len(png),'rasterWidth':64,'rasterHeight':32,'HTMLActiveRequestsExpected':0,'path':str(dest)},indent=2),encoding='utf8')
print(json.dumps({'path':str(dest),'rows':7,'rasterBytes':len(png)}))

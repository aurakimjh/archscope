import pathlib,sys,subprocess
root=pathlib.Path('C:/workspace/archscope');p=root/'.tmp/t613-builder-drag-20261219'
variant=sys.argv[1];assert variant in ['baseline','portal','restore']
dest=root/'apps/engine-native/cmd/archscope-app/frontend/src/components/HttpRequestBuilder.tsx';main=root/'apps/engine-native/cmd/archscope-app/main.go'
original=(p/'portal-production.tsx').read_text(encoding='utf8');mainSource=(p/'main-production.go').read_text(encoding='utf8')
if variant=='restore':
    dest.write_text(original,encoding='utf8',newline='\n');main.write_text(mainSource,encoding='utf8',newline='\n');sys.exit()
source=original if variant=='portal' else subprocess.check_output(['git','show','62590441:apps/engine-native/cmd/archscope-app/frontend/src/components/HttpRequestBuilder.tsx'],cwd=root).decode('utf8')
source=source.replace('useEffect, useRef, useState','useEffect, useLayoutEffect, useRef, useState')
probe='''  const layoutLog = useRef<HTMLPreElement | null>(null);
  useEffect(() => {
    const out = document.createElement("pre");
    out.setAttribute("aria-label", "T613 native layout probe");
    Object.assign(out.style,{position:"fixed",bottom:"2px",right:"2px",pointerEvents:"none",zIndex:"9999",fontSize:"10px",background:"white",color:"black"});
    out.textContent="T613 layout probe ready";document.body.append(out);layoutLog.current=out;
    return ()=>{out.remove();layoutLog.current=null;};
  },[]);
  useLayoutEffect(() => {
    if (!dragActive || !layoutLog.current) return;
    const target = Array.from(document.querySelectorAll<HTMLElement>('[role="region"]')).find(el=>el.textContent===t("httpBuilderDrop"));
    if (!target) {layoutLog.current.textContent="target missing";return;}
    const rect=target.getBoundingClientRect();
    const owner=target.closest("details");
    const hiddenOwner=owner!==null&&!owner.open;
    const style=getComputedStyle(target);
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    layoutLog.current.textContent=JSON.stringify({probe:"T613",targetInBody:target.parentElement===document.body,hiddenDetailsAncestor:hiddenOwner,rect:[rect.x,rect.y,rect.width,rect.height],visibility:style.visibility,hitIsTarget:hit===target||target.contains(hit)});
  },[dragActive,t]);
'''
needle='  const loadRef = useRef(load);';assert needle in source;source=source.replace(needle,probe+needle)
dest.write_text(source,encoding='utf8',newline='\n');main.write_text(mainSource.replace('Title:          "ArchScope",',f'Title:          "ArchScope T613 layout {variant}",'),encoding='utf8',newline='\n')

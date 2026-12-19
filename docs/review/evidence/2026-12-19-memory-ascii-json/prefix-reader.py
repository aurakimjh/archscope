import ctypes as c, json, sys
from ctypes import wintypes as w
assert sys.platform == 'win32' and c.sizeof(c.c_void_p) == 8
kernel=c.WinDLL('kernel32',use_last_error=True)
class MBI(c.Structure):
    _fields_=[('BaseAddress',c.c_void_p),('AllocationBase',c.c_void_p),('AllocationProtect',w.DWORD),('PartitionId',w.WORD),('RegionSize',c.c_size_t),('State',w.DWORD),('Protect',w.DWORD),('Type',w.DWORD)]
kernel.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];kernel.OpenProcess.restype=w.HANDLE
kernel.VirtualQueryEx.argtypes=[w.HANDLE,c.c_void_p,c.POINTER(MBI),c.c_size_t];kernel.VirtualQueryEx.restype=c.c_size_t
kernel.ReadProcessMemory.argtypes=[w.HANDLE,c.c_void_p,c.c_void_p,c.c_size_t,c.POINTER(c.c_size_t)];kernel.ReadProcessMemory.restype=w.BOOL
kernel.CloseHandle.argtypes=[w.HANDLE]
h=kernel.OpenProcess(0x410,False,int(sys.argv[1]))
if not h: raise c.WinError(c.get_last_error())
rows=[];address=0;queries=0
try:
    while address < 0x7fffffffffff:
        info=MBI();queries+=1
        if not kernel.VirtualQueryEx(h,address,c.byref(info),c.sizeof(info)): break
        size=int(info.RegionSize);base=int(info.BaseAddress or 0)
        assert size>0 and base+size>address and queries<500000
        address=base+size
        if size!=1474560 or info.State!=0x1000 or info.Type!=0x20000 or info.Protect&0x101 or not info.Protect&0x66: continue
        assert len(rows)<128
        data=c.create_string_buffer(1024);read=c.c_size_t()
        if not kernel.ReadProcessMemory(h,base,data,len(data),c.byref(read)): continue
        raw=data.raw[:read.value]
        rows.append({'regionBytes':size,'prefixBytes':len(raw),'hex':raw[:80].hex(),'utf8':raw.decode('utf8','replace')[:300],'utf16':raw.decode('utf-16le','replace')[:300]})
finally:kernel.CloseHandle(h)
with open(sys.argv[2],'x',encoding='utf8') as f:json.dump({'readOnly':True,'prefixBytesLimit':1024,'regionBytes':1474560,'regions':rows,'queries':queries},f,ensure_ascii=True,indent=2)

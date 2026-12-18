param(
 [Parameter(Mandatory=$true)][int]$RootProcessId,
 [Parameter(Mandatory=$true)][string]$ExpectedExecutable,
 [string]$ExpectedStartTime = ''
)
$ErrorActionPreference = 'Stop'
$tree = & "$PSScriptRoot/acceptance/layout/sample-owned-process-tree.ps1" -RootProcessId $RootProcessId -ExpectedExecutable $ExpectedExecutable -ExpectedStartTime $ExpectedStartTime | ConvertFrom-Json
$renderers = @($tree.members | Where-Object role -EQ 'renderer')
if ($renderers.Count -ne 1) { throw 'Exactly one owned renderer is required' }
$identity = $renderers[0].identity.Split('/',2)
$renderer = Get-Process -Id ([int]$identity[0])
if ($renderer.StartTime.ToUniversalTime().ToString('o') -ne $identity[1]) { throw 'Renderer start identity changed' }
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class RendererRegionReader {
 [StructLayout(LayoutKind.Sequential)] struct Info {public IntPtr Base,AllocationBase;public uint AllocationProtect;public UIntPtr Size;public uint State,Protect,Type;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,int pid);
 [DllImport("kernel32.dll",SetLastError=true)] static extern UIntPtr VirtualQueryEx(IntPtr process,IntPtr address,out Info info,UIntPtr size);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
 public static Dictionary<string,long> Read(int pid) {
  if(IntPtr.Size!=8)throw new InvalidOperationException("Use 64-bit PowerShell for region accounting");
  IntPtr handle=OpenProcess(0x400,false,pid);if(handle==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
  var totals=new Dictionary<string,long>();
  try {long address=0;int count=0;Info info;
   while(VirtualQueryEx(handle,new IntPtr(address),out info,(UIntPtr)Marshal.SizeOf(typeof(Info))).ToUInt64()!=0) {
    long size=checked((long)info.Size.ToUInt64());if(size<=0||++count>500000)throw new InvalidOperationException("Invalid or unbounded virtual-region walk");
    if(info.State==0x1000){
     string kind=info.Type==0x20000?"private":info.Type==0x40000?"mapped":info.Type==0x1000000?"image":"other";
     uint protect=info.Protect&0xff;string access=(protect==0x10||protect==0x20||protect==0x40||protect==0x80)?"executable":(protect==0x04||protect==0x08)?"read_write":"other_protection";
     string key=kind+"_"+access;long current;totals.TryGetValue(key,out current);totals[key]=checked(current+size);
    }
    long next=checked(info.Base.ToInt64()+size);if(next<=address)break;address=next;
   }
   totals["regions"]=count;return totals;
  }finally{CloseHandle(handle);}
 }
}
'@
$regions=[RendererRegionReader]::Read($renderer.Id)
[pscustomobject]@{schemaVersion=1; scope='VirtualQueryEx committed-region metadata only; no process-memory bytes or allocator attribution'; rootStartTime=$tree.rootStartTime; rendererStartTime=$renderer.StartTime.ToUniversalTime().ToString('o'); rendererPrivateBytes=$renderer.PrivateMemorySize64; regions=$regions; processMemoryRead=$false} | ConvertTo-Json -Depth 5

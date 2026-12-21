$ErrorActionPreference = 'Stop'
$src = @'
using System;
using System.Runtime.InteropServices;
public static class RegistryProbe {
    [DllImport("oleaut32.dll")]
    static extern int LoadRegTypeLib(ref Guid id, ushort major, ushort minor, int locale, out IntPtr library);
    [DllImport("oleaut32.dll", CharSet = CharSet.Unicode)]
    static extern int LoadTypeLibEx(string path, int kind, out IntPtr library);
    public static string Registered(string id, ushort major, ushort minor) {
        var guid = new Guid(id);
        IntPtr lib;
        int result = LoadRegTypeLib(ref guid, major, minor, 0, out lib);
        if (lib != IntPtr.Zero) Marshal.Release(lib);
        return "0x" + unchecked((uint)result).ToString("X8");
    }
    public static string Direct(string path) {
        IntPtr lib;
        int result = LoadTypeLibEx(path, 2, out lib); // REGKIND_NONE
        if (lib != IntPtr.Zero) Marshal.Release(lib);
        return "0x" + unchecked((uint)result).ToString("X8");
    }
}
'@
Add-Type -TypeDefinition $src
$view = if ([Environment]::Is64BitProcess) { 'Registry64' } else { 'Registry32' }
$r = [Microsoft.Win32.RegistryKey]::OpenBaseKey('ClassesRoot',$view)
$iid = '{C3283F65-5BAE-48F2-A377-E3C684323DE4}'
$tlb = '{BBA2B4A5-9CF6-482B-9598-F470F7C2FF78}'
$base = '{3DC6CED6-CFF7-448E-B50D-78A2F5F072AB}'
$mapped = $r.OpenSubKey("Interface\$iid\TypeLib")
try {
    [pscustomobject]@{
        bitness = [IntPtr]::Size * 8
        standaloneInterfaceTypeLib = $(if ($mapped) { $mapped.GetValue('') })
        standaloneInterfaceVersion = $(if ($mapped) { $mapped.GetValue('Version') })
        originalRegisteredLoad = [RegistryProbe]::Registered($tlb,7,0)
        originalBaseRegisteredLoad = [RegistryProbe]::Registered($base,7,0)
        archScopeRegisteredLoad = [RegistryProbe]::Registered('{02AAEB6C-A963-4D5D-9CFA-A2DBB6E5E233}',1,0)
        originalDirectRead = [RegistryProbe]::Direct('C:\Program Files (x86)\IEInspector\HTTPAnalyzerFullV7\HttpAnalyzerStdV7.exe')
    } | ConvertTo-Json
} finally {
    if ($mapped) { $mapped.Dispose() }
    $r.Dispose()
}

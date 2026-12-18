# Read the effective browser-facing WinHTTP view without changing proxy settings.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class BrowserProxyReader {
    [StructLayout(LayoutKind.Sequential)]
    private struct Config {
        [MarshalAs(UnmanagedType.Bool)] public bool AutoDetect;
        public IntPtr PAC, Server, Bypass;
    }
    [DllImport("winhttp.dll", SetLastError=true)]
    private static extern bool WinHttpGetIEProxyConfigForCurrentUser(out Config config);
    [DllImport("kernel32.dll")] private static extern IntPtr GlobalFree(IntPtr pointer);
    public sealed class Result {
        public bool autoDetect {get;set;}
        public string server {get;set;}
        public string bypass {get;set;}
        public string pac {get;set;}
    }
    public static Result Read() {
        Config config;
        if (!WinHttpGetIEProxyConfigForCurrentUser(out config)) throw new Win32Exception(Marshal.GetLastWin32Error());
        try { return new Result {autoDetect=config.AutoDetect, server=Marshal.PtrToStringUni(config.Server)??"", bypass=Marshal.PtrToStringUni(config.Bypass)??"", pac=Marshal.PtrToStringUni(config.PAC)??""}; }
        finally {if(config.Server!=IntPtr.Zero)GlobalFree(config.Server);if(config.Bypass!=IntPtr.Zero)GlobalFree(config.Bypass);if(config.PAC!=IntPtr.Zero)GlobalFree(config.PAC);}
    }
}
'@
[BrowserProxyReader]::Read() | ConvertTo-Json -Compress

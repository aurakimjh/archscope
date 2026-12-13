# Read WinINet's default LAN settings for the current Windows user.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class UserProxyReader
{
    [StructLayout(LayoutKind.Explicit, Size = 8)]
    private struct Value
    {
        [FieldOffset(0)] public uint Flags;
        [FieldOffset(0)] public IntPtr Text;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Option
    {
        public uint Id;
        public Value Value;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct OptionList
    {
        public uint Size;
        public IntPtr Connection;
        public uint Count;
        public uint OptionError;
        public IntPtr Options;
    }

    [DllImport("wininet.dll", EntryPoint = "InternetQueryOptionW", SetLastError = true)]
    private static extern bool InternetQueryOption(
        IntPtr handle, uint option, ref OptionList buffer, ref uint size);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalFree(IntPtr memory);

    public sealed class Settings
    {
        public uint flags { get; set; }
        public string server { get; set; }
        public string bypass { get; set; }
        public string pac { get; set; }
    }

    public static Settings Read()
    {
        // Microsoft specifies querying FLAGS_UI before falling back to FLAGS.
        try { return Query(10); }
        catch (Win32Exception) { return Query(1); }
    }

    private static Settings Query(uint flagsOption)
    {
        uint[] ids = { flagsOption, 2, 3, 4 };
        int stride = Marshal.SizeOf(typeof(Option));
        IntPtr buffer = Marshal.AllocHGlobal(stride * ids.Length);
        try
        {
            for (int i = 0; i < ids.Length; i++)
                Marshal.StructureToPtr(new Option { Id = ids[i] }, IntPtr.Add(buffer, stride * i), false);

            uint size = (uint)Marshal.SizeOf(typeof(OptionList));
            var list = new OptionList { Size = size, Count = (uint)ids.Length, Options = buffer };
            // INTERNET_OPTION_PER_CONNECTION_OPTION. A null connection selects LAN.
            if (!InternetQueryOption(IntPtr.Zero, 75, ref list, ref size))
                throw new Win32Exception(Marshal.GetLastWin32Error());

            return new Settings {
                flags = At(buffer, 0, stride).Value.Flags,
                server = ReadText(buffer, 1, stride),
                bypass = ReadText(buffer, 2, stride),
                pac = ReadText(buffer, 3, stride)
            };
        }
        finally
        {
            for (int i = 1; i < ids.Length; i++)
            {
                IntPtr text = At(buffer, i, stride).Value.Text;
                if (text != IntPtr.Zero) GlobalFree(text);
            }
            Marshal.FreeHGlobal(buffer);
        }
    }

    private static Option At(IntPtr buffer, int index, int stride)
    {
        return (Option)Marshal.PtrToStructure(IntPtr.Add(buffer, index * stride), typeof(Option));
    }

    private static string ReadText(IntPtr buffer, int index, int stride)
    {
        return Marshal.PtrToStringUni(At(buffer, index, stride).Value.Text) ?? "";
    }
}
'@
[UserProxyReader]::Read() | ConvertTo-Json -Compress

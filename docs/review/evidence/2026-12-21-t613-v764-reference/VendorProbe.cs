using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using HTTPAnalyzer;
using VendorStandalone;

// The two references are generated with TlbImp from the installed V7 binaries.
// This test loads owned offline data and never starts WinINet capture or cleanup.
internal static class VendorProbe {
    private static readonly Guid Original = new Guid("d7a90400-df06-4cdc-88ba-7e684ef650dd");
    private static readonly Guid ArchScope = new Guid("8ae58b7f-e26a-4b0f-98f1-48765c98e71a");
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);

    [DllImport("ole32.dll")]
    private static extern int CoSetProxyBlanket(IntPtr proxy, uint authn, uint authz, IntPtr name,
        uint authnLevel, uint impLevel, IntPtr identity, uint flags);

    private static T Typed<T>(object value, bool setBlanket) where T : class {
        var typed = (T)value;
        if (setBlanket) {
            var proxy = Marshal.GetComInterfaceForObject(typed, typeof(T));
            try {
                int result = CoSetProxyBlanket(proxy, UInt32.MaxValue, UInt32.MaxValue,
                    IntPtr.Zero, 0, 3, IntPtr.Zero, 0);
                Marshal.ThrowExceptionForHR(result);
            } finally { Marshal.Release(proxy); }
        }
        return typed;
    }

    private static void Release(object value) {
        if (value != null && Marshal.IsComObject(value)) Marshal.ReleaseComObject(value);
    }

    private static object Body(object value) {
        var bytes = value as byte[] ?? new byte[0];
        using (var sha = SHA256.Create()) {
            return new { bytes = bytes.Length, sha256 = BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant() };
        }
    }

    private static object Headers(INameValues values) {
        var fields = new List<object>();
        try {
            for (int i = 0; i < values.Count; i++) {
                INameValue field = values[i];
                try { fields.Add(new { name = field.Name, value = field.Value }); }
                finally { Release(field); }
            }
        } finally { Release(values); }
        return fields;
    }

    private static string Route(string url) {
        Uri parsed;
        if (!Uri.TryCreate(url, UriKind.Absolute, out parsed) || !parsed.IsLoopback)
            throw new InvalidOperationException("Only the owned loopback fixture may be reported.");
        return parsed.PathAndQuery;
    }

    private static string HResult(COMException ex) {
        return "0x" + unchecked((uint)ex.ErrorCode).ToString("x8", CultureInfo.InvariantCulture);
    }

    private static object Optional(Func<object> read) {
        try { return new { value = read() }; }
        catch (COMException error) { return new { error = HResult(error) }; }
    }

    private static object Row(ILogEntry entry, bool archScope) {
        IRequest request = null;
        IResponse response = null;
        IResponseContent content = null;
        try {
            entry = Typed<ILogEntry>(entry, archScope);
            request = Typed<IRequest>(entry.Request, archScope);
            response = Typed<IResponse>(entry.Response, archScope);
            content = Typed<IResponseContent>(entry.Content, archScope);
            return new {
                route = Route(entry.URL), method = entry.Method, status = entry.HTTPStatusCode,
                duration = entry.TimeDuration, complete = entry.IsComplete, redirect = entry.IsRedirect,
                redirectUrl = entry.RedirectURL ?? "", process = Path.GetFileName(entry.ProcessName ?? ""),
                requestHeaders = Optional(() => Headers(request.Headers)),
                responseHeaders = Optional(() => Headers(response.Headers)),
                request = Optional(() => Body(request.PostData)), response = Optional(() => Body(content.Data)),
                requestSize = Optional(() => request.PostDataSize), contentSize = Optional(() => content.Size),
                contentType = Optional(() => content.MimeType), error = Optional(() => entry.HasError)
            };
        } finally { Release(content); Release(response); Release(request); Release(entry); }
    }

    private static object Filter(IHTTPAnalyzerStandAlone controller, string path, bool archScope) {
        ILog log = null;
        var selected = new List<string>();
        var flagged = new List<string>();
        try {
            controller.SetFilter(path);
            log = Typed<ILog>(controller.Log, archScope);
            for (int i = 0; i < log.FilteredCount; i++) {
                ILogEntry entry = log.get_FilteredItem(i);
                try { selected.Add(Route(entry.URL)); }
                finally { Release(entry); }
            }
            for (int i = 0; i < log.Count; i++) {
                ILogEntry entry = log[i];
                try { if (entry.IsFiltered) flagged.Add(Route(entry.URL)); }
                finally { Release(entry); }
            }
            return new { active = controller.IsFiltered, count = log.Count, selected, flagged };
        } catch (COMException error) {
            return new { error = HResult(error) };
        } finally {
            Release(log);
            controller.ClearFilter();
        }
    }

    [STAThread]
    private static int Main(string[] args) {
        if (args.Length != 6 || !(args[0] == "original" || args[0] == "archscope")) return 2;
        bool archScope = args[0] == "archscope";
        var source = Path.GetFullPath(args[1]);
        var filters = Path.GetFullPath(args[2]);
        var output = Path.GetFullPath(args[3]);
        int want = Int32.Parse(args[4], CultureInfo.InvariantCulture);
        bool export = args[5] == "exports";
        object raw = null;
        IHTTPAnalyzerStandAlone controller = null;
        ILog log = null;
        bool ownsInput = false;
        bool? priorVisible = null;
        var report = new Dictionary<string, object>();
        report["clientBits"] = IntPtr.Size * 8;
        report["mode"] = args[0];
        report["passed"] = false;
        var rows = new List<object>();
        try {
            raw = Activator.CreateInstance(Type.GetTypeFromCLSID(archScope ? ArchScope : Original, true));
            controller = Typed<IHTTPAnalyzerStandAlone>(raw, archScope);
            var inherited = Typed<IHTTPAnalyzer>(raw, archScope);
            log = Typed<ILog>(inherited.Log, archScope);
            if (inherited.IsLogging || log.Count != 0)
                throw new InvalidOperationException("The COM server already owns a recording or loaded log.");
            Release(log);
            log = null;
            report["initialPaused"] = inherited.IsPaused;
            report["defaultMaxLogSize"] = inherited.MaxLogSize;
            report["attachMissing"] = controller.AttachProcessByID(Int32.MaxValue);
            priorVisible = controller.Visible;
            controller.Visible = false;
            report["hideReadback"] = !controller.Visible;
            controller.LoadLog(source);
            ownsInput = true;
            DateTime deadline = DateTime.UtcNow.AddSeconds(30);
            while (true) {
                log = Typed<ILog>(controller.Log, archScope);
                if (log.Count == want) break;
                Release(log);
                log = null;
                if (DateTime.UtcNow >= deadline) throw new TimeoutException("Loaded rows did not reach the fixture count.");
                System.Threading.Thread.Sleep(200);
            }
            var flags = new List<bool>();
            for (int i = 0; i < log.Count; i++) {
                var entry = log[i];
                flags.Add(entry.IsFiltered);
                rows.Add(Row(entry, archScope));
            }
            report["rows"] = rows;
            report["flagsWithoutFilter"] = flags;
            Release(log);
            log = null;
            var observations = new Dictionary<string, object>();
            if (Directory.Exists(filters)) {
                foreach (var file in Directory.GetFiles(filters, "*.flt").OrderBy(x => x, StringComparer.Ordinal))
                    observations[Path.GetFileName(file)] = Filter(controller, file, archScope);
            }
            report["filters"] = observations;
            report["clearFilter"] = !controller.IsFiltered;
            if (export) {
                var preset = Path.Combine(filters, "13.Verb is POST.flt");
                if (File.Exists(preset)) {
                    controller.SetFilter(preset);
                    controller.SaveLog(Path.Combine(output, "active-filter.halog"), LogType.NativeLog);
                    controller.ClearFilter();
                }
                controller.SaveLog(Path.Combine(output, "result.halog"), LogType.NativeLog);
                controller.SaveLog(Path.Combine(output, "full.xml"), LogType.XMLLogFull);
                controller.SaveLog(Path.Combine(output, "compact.xml"), LogType.XMLLogCompact);
                controller.SaveLog(Path.Combine(output, "urls.txt"), LogType.URLListLog);
            }
            controller.Clear();
            log = Typed<ILog>(controller.Log, archScope);
            report["clearCount"] = log.Count;
            report["passed"] = true;
            return 0;
        } catch (Exception error) {
            report["error"] = error.ToString();
            return 1;
        } finally {
            Release(log);
            if (controller != null) {
                if (ownsInput) { try { controller.ClearFilter(); controller.Clear(); } catch (COMException) {} }
                if (priorVisible.HasValue) { try { controller.Visible = priorVisible.Value; } catch (COMException) {} }
            }
            if (raw != null) Marshal.FinalReleaseComObject(raw);
            File.WriteAllText(Path.Combine(output, "result.json"), new JavaScriptSerializer().Serialize(report), Utf8);
        }
    }
}

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using HTTPAnalyzer;
using VendorStandalone;

[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
public sealed class LiveSink : ILogEvents {
    internal readonly List<SeenEvent> Events = new List<SeenEvent>();
    internal readonly List<string> Errors = new List<string>();
    internal string Marker;
    public void OnNewEntry(ILogEntry entry, ref bool discard) {
        Observe(entry, "new", ref discard);
    }
    public void OnUpdateEntry(ILogEntry entry) {
        bool discard = false;
        Observe(entry, "update", ref discard);
    }
    private void Observe(ILogEntry entry, string kind, ref bool discard) {
        long tick = Stopwatch.GetTimestamp();
        try {
            string route = new Uri(entry.URL).AbsolutePath;
            if (!route.StartsWith("/t613/" + Marker + "/", StringComparison.Ordinal)) return;
            string label = route.Substring(route.LastIndexOf('/') + 1);
            if (kind == "new" && label == "drop") discard = true;
            long? bytesReceived = null;
            try { bytesReceived = entry.BytesReceived; } catch (COMException) {}
            var observed = new SeenEvent { kind = kind, label = label, complete = entry.IsComplete,
                status = entry.HTTPStatusCode, discard = discard, tick = tick, bytesReceived = bytesReceived };
            observed.snapshotEndTick = Stopwatch.GetTimestamp();
            Events.Add(observed);
        } catch (Exception error) { Errors.Add(error.GetType().Name + ": " + error.Message); }
    }
}
public sealed class SeenEvent {
    public string kind, label;
    public bool complete, discard;
    public int status;
    public long tick, snapshotEndTick;
    public long? bytesReceived;
}

internal static class VendorLive {
    private const string Peer = "http://192.168.56.1";
    private static readonly Guid Original = new Guid("d7a90400-df06-4cdc-88ba-7e684ef650dd");
    private static readonly Guid ArchScope = new Guid("8ae58b7f-e26a-4b0f-98f1-48765c98e71a");
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    private static readonly string[] CadenceRoutes = {
        "small-fast", "large-fast", "large-head", "large-tail", "large-split",
        "small-tail", "small-hold", "small-fast-repeat"
    };
    private static readonly string[] RepeatRoutes = {
        "small-fast", "large-fast", "large-split", "large-split-repeat", "small-fast-repeat"
    };
    private static readonly string[] FastRoutes = { "small-fast", "large-fast", "small-fast-repeat" };

    [DllImport("ole32.dll")]
    private static extern int CoSetProxyBlanket(IntPtr proxy, uint authn, uint authz, IntPtr name,
        uint authnLevel, uint impersonation, IntPtr identity, uint capabilities);
    [StructLayout(LayoutKind.Sequential)]
    private struct Message {
        public IntPtr Window;
        public uint Value;
        public UIntPtr WParam;
        public IntPtr LParam;
        public uint Time;
        public int X, Y;
        public uint Private;
    }
    [DllImport("user32.dll")]
    private static extern bool PeekMessage(out Message message, IntPtr window, uint min, uint max, uint remove);
    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref Message message);
    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref Message message);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool InternetSetCookie(string url, string name, string value);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool InternetGetCookie(string url, string name, StringBuilder result, ref uint size);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr InternetOpen(string agent, uint access, string proxy, string bypass, uint flags);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr InternetOpenUrl(IntPtr session, string url, string headers, uint length, uint flags, IntPtr context);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool HttpQueryInfo(IntPtr request, uint query, out int value, ref uint bytes, IntPtr index);
    [DllImport("wininet.dll", SetLastError = true)]
    private static extern bool InternetReadFile(IntPtr request, byte[] data, uint size, out uint read);
    [DllImport("wininet.dll", SetLastError = true)]
    private static extern bool InternetCloseHandle(IntPtr handle);
    [DllImport("wininet.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool InternetSetOption(IntPtr handle, uint option, IntPtr data, uint bytes);

    private static void Require(bool condition, string message) {
        if (!condition) throw new InvalidOperationException(message);
    }
    private static void Release(object obj) {
        if (obj != null && Marshal.IsComObject(obj)) Marshal.ReleaseComObject(obj);
    }
    private static T Secure<T>(T value, bool enabled) where T : class {
        if (!enabled) return value;
        IntPtr proxy = Marshal.GetComInterfaceForObject(value, typeof(T));
        try { Marshal.ThrowExceptionForHR(CoSetProxyBlanket(proxy, UInt32.MaxValue, UInt32.MaxValue, IntPtr.Zero, 0, 3, IntPtr.Zero, 0)); }
        finally { Marshal.Release(proxy); }
        return value;
    }
    private static void Pump() {
        Message msg;
        while (PeekMessage(out msg, IntPtr.Zero, 0, 0, 1)) {
            TranslateMessage(ref msg);
            DispatchMessage(ref msg);
        }
    }
    private static bool Until(int ms, Func<bool> condition) {
        var watch = Stopwatch.StartNew();
        do {
            Pump();
            if (condition()) return true;
            Thread.Sleep(20);
        } while (watch.ElapsedMilliseconds < ms);
        return false;
    }
    private static void Write(string path, object value) {
        File.WriteAllText(path + ".tmp", Json.Serialize(value), Utf8);
        File.Move(path + ".tmp", path);
    }
    private static bool TryRead(string path, out string json) {
        json = null;
        try {
            // The producer closes the temporary file before publishing it.
            using (var stream = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var reader = new StreamReader(stream, Utf8)) {
                json = reader.ReadToEnd();
                return true;
            }
        } catch (FileNotFoundException) {
            return false;
        } catch (IOException error) {
            int code = error.HResult & 0xffff;
            if (code != 32 && code != 33) throw;
            return false;
        }
    }
    private static void Win(bool result, string call) {
        if (!result) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), call);
    }
    private static bool Cookie(string name) {
        var value = new StringBuilder(256);
        uint size = 256;
        Win(InternetGetCookie(Peer + "/", null, value, ref size) || Marshal.GetLastWin32Error() == 259,
            "InternetGetCookie for owned actor");
        return value.ToString().Split(';').Any(item => item.Trim() == name + "=fixture");
    }
    private static object Request(string token, string label, string proxy, string pace) {
        bool direct = String.IsNullOrEmpty(proxy);
        var session = InternetOpen("ArchScope T613 owned test actor", direct ? 1U : 3U,
            direct ? null : "http=" + proxy, null, 0);
        Win(session != IntPtr.Zero, "InternetOpen");
        IntPtr handle = IntPtr.Zero;
        long startedTick = Stopwatch.GetTimestamp(), headersTick, eofTick, firstBodyTick = 0, halfBodyTick = 0;
        int status;
        uint count, bodyBytes = 0;
        try {
            string query = pace == "paced" ? "?pace=staged" : "";
            handle = InternetOpenUrl(session, Peer + "/t613/" + token + "/" + label + query, null, 0,
                0x84000000, IntPtr.Zero);
            Win(handle != IntPtr.Zero, "InternetOpenUrl for owned peer");
            headersTick = Stopwatch.GetTimestamp();
            uint size = 4;
            Win(HttpQueryInfo(handle, 0x20000013, out status, ref size, IntPtr.Zero), "HttpQueryInfo");
            var scratch = new byte[256];
            do {
                Win(InternetReadFile(handle, scratch, (uint)scratch.Length, out count), "InternetReadFile");
                if (count > 0 && bodyBytes == 0) firstBodyTick = Stopwatch.GetTimestamp();
                bodyBytes += count;
                if (bodyBytes >= 8100 && halfBodyTick == 0) halfBodyTick = Stopwatch.GetTimestamp();
            } while (count != 0);
            eofTick = Stopwatch.GetTimestamp();
            if (label == "small-hold") Thread.Sleep(800);
        } finally {
            if (handle != IntPtr.Zero) InternetCloseHandle(handle);
            InternetCloseHandle(session);
        }
        return new { status, startedTick, headersTick, firstBodyTick, halfBodyTick, eofTick,
            handleClosedTick = Stopwatch.GetTimestamp(), bodyBytes };
    }
    private static int Actor(string dir, string token, string identity) {
        string name = "t613_" + token + "_" + identity;
        Write(Path.Combine(dir, "ready.json"), new { pid = Process.GetCurrentProcess().Id, bits = IntPtr.Size * 8 });
        var deadline = DateTime.UtcNow.AddMinutes(5);
        int sequence = 0;
        while (DateTime.UtcNow < deadline) {
            var path = Path.Combine(dir, "call-" + sequence + ".json");
            string json;
            if (!TryRead(path, out json)) { Thread.Sleep(80); continue; }
            var command = Json.Deserialize<Dictionary<string, string>>(json);
            if (command["kind"] == "stop") return 0;
            object result;
            try {
                switch (command["kind"]) {
                    case "seed":
                        Win(InternetSetCookie(Peer + "/", name, "fixture; path=/"), "InternetSetCookie");
                        result = new { present = Cookie(name) };
                        break;
                    case "read":
                        result = new { present = Cookie(name) };
                        break;
                    case "reset":
                        Win(InternetSetOption(IntPtr.Zero, 42, IntPtr.Zero, 0), "InternetSetOption");
                        result = new { present = Cookie(name) };
                        break;
                    case "get":
                        string label = command["label"];
                        Require(new[] { "keep", "drop", "paused", "after", "small-head" }.Contains(label) ||
                            CadenceRoutes.Contains(label) || RepeatRoutes.Contains(label), "Unrecognized fixture route");
                        string proxy = command["proxy"];
                        Require(proxy == "" || proxy.StartsWith("127.0.0.1:", StringComparison.Ordinal), "Unexpected proxy");
                        result = Request(token, label, proxy, command["pace"]);
                        break;
                    default:
                        throw new InvalidOperationException("Unrecognized fixture command");
                }
            } catch (Exception error) { result = new { error = error.Message }; }
            Write(Path.Combine(dir, "reply-" + sequence + ".json"), result);
            sequence++;
        }
        return 1;
    }
    private sealed class Client : IDisposable {
        internal readonly Process Process;
        private readonly string dir;
        private int sequence;
        internal Client(string root, string token, string name, int bits) {
            dir = Path.Combine(root, name);
            Directory.CreateDirectory(dir);
            string exe = Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location),
                bits == 32 ? "VendorLive-x86.exe" : "VendorLive-x64.exe");
            Process = Process.Start(new ProcessStartInfo(exe, "actor \"" + dir + "\" " + token + " " + name) {
                UseShellExecute = false, CreateNoWindow = true
            });
            try {
                string json = null;
                string path = Path.Combine(dir, "ready.json");
                Require(Until(15000, () => TryRead(path, out json)), "WinINet actor did not start");
                var ready = Json.Deserialize<Dictionary<string, int>>(json);
                Require(ready["bits"] == bits && ready["pid"] == Process.Id, "Wrong WinINet actor identity");
            } catch {
                if (!Process.HasExited) Process.Kill();
                Process.Dispose();
                throw;
            }
        }
        internal Dictionary<string, object> Run(string kind, string label = "", string proxy = "", string pace = "fast") {
            int id = sequence++;
            Write(Path.Combine(dir, "call-" + id + ".json"), new { kind, label, proxy, pace });
            string result = Path.Combine(dir, "reply-" + id + ".json");
            string json = null;
            Require(Until(15000, () => TryRead(result, out json)), "WinINet actor timed out during " + kind + "/" + label);
            var data = Json.Deserialize<Dictionary<string, object>>(json);
            Require(!data.ContainsKey("error"), data.ContainsKey("error") ? (string)data["error"] : "");
            return data;
        }
        public void Dispose() {
            if (!Process.HasExited) {
                Write(Path.Combine(dir, "call-" + sequence + ".json"), new { kind = "stop" });
                if (!Process.WaitForExit(3000)) Process.Kill();
            }
            Process.Dispose();
        }
    }
    private static List<string> Routes(ILog log, string marker) {
        var rows = new List<string>();
        for (int i = 0; i < log.Count; i++) {
            var entry = log[i];
            try {
                string route = new Uri(entry.URL).AbsolutePath;
                Require(route.StartsWith("/t613/" + marker + "/", StringComparison.Ordinal), "Non-fixture request in test log");
                rows.Add(route.Substring(route.LastIndexOf('/') + 1));
            } finally { Release(entry); }
        }
        return rows;
    }
    private static int Run(bool arch, string output, bool cookiesOnly, bool logEvents,
            int targetBits, string pace, bool extended, bool paceDiscardedRequest, string[] cadenceRoutes,
            int firstRequestDelayMs) {
        var report = new Dictionary<string, object>();
        report["archScope"] = arch;
        report["clientBits"] = IntPtr.Size * 8;
        report["targetBits"] = targetBits;
        report["pace"] = pace;
        report["ticksPerSecond"] = Stopwatch.Frequency;
        report["passed"] = false;
        string token = Guid.NewGuid().ToString("N").Substring(0,12);
        report["marker"] = token;
        object raw = null;
        IHTTPAnalyzerStandAlone controller = null;
        ILog log = null;
        IConnectionPoint point = null;
        int cookie = 0;
        bool started = false;
        var sink = new LiveSink { Marker = token };
        try {
            using (var actor = new Client(output, token, "selected", targetBits))
            using (var sentinel = new Client(output, token, "sentinel", targetBits)) {
                raw = Activator.CreateInstance(Type.GetTypeFromCLSID(arch ? ArchScope : Original, true));
                controller = Secure((IHTTPAnalyzerStandAlone)raw, arch);
                Require(!controller.IsLogging && controller.Log.Count == 0, "An existing log would be replaced");
                if (arch) raw.GetType().InvokeMember("Backend", BindingFlags.SetProperty, null, raw, new object[]{"explicit_proxy"});
                Require(controller.AttachProcessByID(actor.Process.Id), "Owned process attach was refused");
                report["ownedProcessAttached"] = true;
                if (!cookiesOnly) {
                    controller.Start();
                    started = true;
                    Require(controller.IsLogging, "Capture did not enter logging state");
                    string proxy = arch ? (string)raw.GetType().InvokeMember("ProxyAddress",BindingFlags.GetProperty,null,raw,null) : "";
                    log = Secure(controller.Log, arch);
                    report["connectionPointSource"] = logEvents ? "log" : "controller";
                    var container = logEvents
                        ? Secure((IConnectionPointContainer)log, arch)
                        : Secure((IConnectionPointContainer)controller, arch);
                    Guid outgoing = typeof(ILogEvents).GUID;
                    container.FindConnectionPoint(ref outgoing, out point);
                    point = Secure(point, arch);
                    point.Advise(sink, out cookie);
                    long advisedTick = Stopwatch.GetTimestamp();
                    Require(cookie != 0, "Empty subscription cookie");
                    report["advised"] = true;
                    if (cadenceRoutes != null) {
                        var observations = new Dictionary<string, object>();
                        string[] order;
                        if (pace == "head-first" || pace == "hold-first") {
                            string timingRoute = pace == "head-first" ? "small-head" : "small-hold";
                            order = cadenceRoutes.Select(route => route == "small-fast" ? timingRoute : route).ToArray();
                        } else {
                            string first = pace == "paced" ? "large-split" :
                                (pace == "large-first" ? "large-fast" : "small-fast");
                            order = cadenceRoutes.OrderBy(route => route == first ? 0 : 1).ToArray();
                        }
                        report["cadenceOrder"] = order;
                        report["advisedTick"] = advisedTick;
                        report["firstRequestDelayMs"] = firstRequestDelayMs;
                        if (firstRequestDelayMs != 0) Until(firstRequestDelayMs, () => false);
                        report["firstDispatchTick"] = Stopwatch.GetTimestamp();
                        foreach (string route in order) {
                            var response = actor.Run("get", route, proxy);
                            Require((int)response["status"] == 200, "Cadence request failed");
                            Until(3000, () => false);
                            response["standardEndTick"] = Stopwatch.GetTimestamp();
                            bool firstTimingRoute = route == order[0] && (pace == "head-first" || pace == "hold-first");
                            if (extended && (route == "small-fast" || route == "large-fast" || firstTimingRoute)) Until(7000, () => false);
                            response["observationEndTick"] = Stopwatch.GetTimestamp();
                            observations.Add(route, response);
                        }
                        report["cadence"] = observations;
                    } else {
                        var kept = actor.Run("get", "keep", proxy, pace);
                        Require((int)kept["status"] == 200, "Keep request failed");
                        report["keepResponse"] = kept;
                        report["keptNew"] = Until(7000, () => sink.Events.Any(e => e.kind == "new" && e.label == "keep"));
                        report["keptUpdateCompleted"] = Until(3000, () => sink.Events.Any(e => e.kind == "update" && e.label == "keep" && e.complete));
                        if (extended) {
                            Until(7000, () => false);
                            report["keptUpdateCompletedBeforeDrop"] = sink.Events.Any(e => e.kind == "update" && e.label == "keep" && e.complete);
                        }
                    }
                    var dropped = actor.Run("get", "drop", proxy, paceDiscardedRequest ? pace : "fast");
                    Require((int)dropped["status"] == 200, "Discarded request did not reach peer");
                    report["dropResponse"] = dropped;
                    report["discardRequested"] = Until(7000, () => sink.Events.Any(e => e.kind == "new" && e.label == "drop" && e.discard));
                    controller.Pause();
                    Require(controller.IsPaused, "Pause readback failed");
                    Require((int)actor.Run("get", "paused", proxy)["status"] == 200, "Paused request did not reach peer");
                    controller.Resume();
                    Require(!controller.IsPaused, "Resume readback failed");
                    point.Unadvise(cookie);
                    cookie = 0;
                    int eventsBefore = sink.Events.Count;
                    Require((int)actor.Run("get", "after", proxy)["status"] == 200, "Post-unadvise request failed");
                    Until(800, () => false);
                    report["unadviseStoppedNotifications"] = sink.Events.Count == eventsBefore;
                }
                if (cadenceRoutes == null) TestCookies(controller, actor, sentinel, report);
                if (started) {
                    controller.Stop();
                    started = false;
                    Require(!controller.IsLogging, "Capture did not stop");
                    Release(log);
                    log = Secure(controller.Log, arch);
                    report["logRows"] = Routes(log, token);
                    controller.SaveLog(Path.Combine(output,"events.halog"), LogType.NativeLog);
                }
                report["passed"] = true;
                return 0;
            }
        } catch (Exception error) {
            report["error"] = error.ToString();
            return 1;
        } finally {
            report["events"] = sink.Events;
            report["callbackErrors"] = sink.Errors;
            if (cookie != 0 && point != null) { try { point.Unadvise(cookie); } catch (COMException) {} }
            if (started && controller != null) { try { controller.Stop(); } catch (COMException) {} }
            Release(point);
            Release(log);
            if (raw != null) Marshal.FinalReleaseComObject(raw);
            File.WriteAllText(Path.Combine(output,"result.json"),Json.Serialize(report), Utf8);
        }
    }
    private static void TestCookies(IHTTPAnalyzerStandAlone controller, Client actor, Client sentinel,
            Dictionary<string, object> report) {
        report["cookieSelectedBefore"] = actor.Run("seed")["present"];
        report["cookieSentinelBefore"] = sentinel.Run("seed")["present"];
        try {
            controller.DeleteSessionCookies();
            report["cookieCall"] = "returned";
        } catch (COMException error) { report["cookieCall"] = "0x" + unchecked((uint)error.ErrorCode).ToString("X8"); }
        report["cookieSelectedAfter"] = actor.Run("read")["present"];
        report["cookieSentinelAfter"] = sentinel.Run("read")["present"];
        Until(1200, () => false);
        report["cookieSelectedSettled"] = actor.Run("read")["present"];
        report["cookieSentinelSettled"] = sentinel.Run("read")["present"];
        report["cookieReseeded"] = actor.Run("seed")["present"];
        report["cookieSelectedAfterOwnReset"] = actor.Run("reset")["present"];
        report["cookieSentinelAfterOwnReset"] = sentinel.Run("read")["present"];
        sentinel.Run("reset");
    }
    private static int OriginalSubscription(string output) {
        object raw = null;
        ILog log = null;
        IConnectionPoint point = null;
        int token = 0;
        var report = new Dictionary<string, object>();
        report["clientBits"] = IntPtr.Size * 8;
        report["passed"] = false;
        var sink = new LiveSink();
        try {
            raw = Activator.CreateInstance(Type.GetTypeFromCLSID(Original, true));
            var controller = (IHTTPAnalyzerStandAlone)raw;
            log = controller.Log;
            Require(!controller.IsLogging && log.Count == 0, "A recording or loaded log was already open");
            Guid wanted = typeof(ILogEvents).GUID;
            ((IConnectionPointContainer)log).FindConnectionPoint(ref wanted, out point);
            Guid actual;
            point.GetConnectionInterface(out actual);
            Require(actual == wanted, "Unexpected outgoing interface");
            point.Advise(sink, out token);
            Require(token != 0, "Empty subscription identifier");
            point.Unadvise(token);
            token = 0;
            report["outgoingIID"] = actual.ToString("B");
            report["idleAdviseAndUnadvise"] = true;
            report["passed"] = true;
            return 0;
        } catch (Exception error) {
            report["error"] = error.ToString();
            return 1;
        } finally {
            if (token != 0) point.Unadvise(token);
            Release(point);
            Release(log);
            if (raw != null) Marshal.FinalReleaseComObject(raw);
            File.WriteAllText(Path.Combine(output, "result.json"), Json.Serialize(report), Utf8);
        }
    }
    [STAThread]
    private static int Main(string[] args) {
        if (args.Length == 4 && args[0] == "actor") return Actor(args[1],args[2],args[3]);
        if (args.Length == 2 && args[0] == "original-subscription") return OriginalSubscription(Path.GetFullPath(args[1]));
        bool extended = args.Length == 6 && args[5] == "observe";
        bool settledFast = args.Length > 0 && args[0] == "test-fast-cadence-settled";
        bool fastCadence = settledFast || (args.Length > 0 && args[0] == "test-fast-cadence");
        if ((args.Length != 3 && args.Length != 5 && !extended) ||
                (args[0] != "test" && args[0] != "test-log" && args[0] != "test-progress" &&
                    args[0] != "test-cadence" && args[0] != "test-repeat" && !fastCadence && args[0] != "cookies") ||
                (args[1] != "original" && args[1] != "archscope")) return 2;
        int bits = IntPtr.Size * 8;
        string pace = "fast";
        if (args.Length >= 5) {
            if (args[3] != "32" && args[3] != "64") return 2;
            bits = Int32.Parse(args[3]);
            pace = args[4];
            if (pace != "fast" && pace != "paced" &&
                !(pace == "large-first" && (args[0] == "test-repeat" || fastCadence)) &&
                !(fastCadence && (pace == "head-first" || pace == "hold-first"))) return 2;
            if (pace == "paced" && fastCadence) return 2;
        }
        string[] cadenceRoutes = args[0] == "test-repeat" ? RepeatRoutes :
            fastCadence ? FastRoutes :
            (args[0] == "test-cadence" ? CadenceRoutes : null);
        return Run(args[1] == "archscope", Path.GetFullPath(args[2]), args[0] == "cookies",
            args[0] == "test-log", bits, pace, extended, args[0] == "test-progress", cadenceRoutes, settledFast ? 2000 : 0);
    }
}

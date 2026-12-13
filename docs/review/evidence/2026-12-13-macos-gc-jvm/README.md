# macOS GC tooltips and JVM input verification

On 2026-12-13, the refreshed public RC2 opened in a visible macOS arm64 window.
The app ZIP and executable hashes matched the publication receipt. The bundle
passed strict signature verification. The owned GC fixture uses the four
`raw_line` entries under `tables` in the [earlier analysis result](../2026-11-19-gc-tooltip/analysis.json).
The [tooltip receipt](gc-tooltips.json) records three points each on Pause, Heap
with the pause overlay off, and Heap with the overlay on. The initial native
run placed the pointer by coordinate click. A follow-up used only macOS mouse
move events after selecting each chart and verified the same nine tooltips in
the native accessibility tree, including Remark with absent heap values and
Cleanup at exactly 0 ms. See the [mouse-move receipt](gc-mousemove.json).

The released main window leaves Wails `EnableFileDrop` unset. Its shared file
dock expects a `File.path` value, which the earlier JVM audit supplied on a
synthetic DOM event. The macOS fix enables the AppKit drop destination and
routes the Wails `WindowFilesDropped` event back to the marked dock in the
main WebView. That dock uses the same path selection as the native file picker.

In the rebuilt app, the native file picker and the [platform-drop IPC audit](drop-ipc.json)
each produced 10 samples from both controlled async-profiler HTML templates.
Both `jcmd Thread.print -l` and `jstack -l` inputs from an owned Temurin 21.0.10
JVM automatically switched from single to multi mode and showed all 20 numbered
captures. The IPC audit also checked that dropping outside the dock left the
selection empty. It starts at Wails' `handlePlatformFileDrop` entry point, after
AppKit delivery. The same audit with the original Go window options stopped at
`Native file drop is disabled`. The [Finder follow-up](finder-drop.json) used
macOS mouse down, drag and mouse up events between two visible native windows.
All four files appeared in their assigned dock before analysis. The two HTML
profiles each showed 10 samples, and the two JDK21 dumps each entered multi
mode automatically and displayed all 20 numbered captures.

## Reproduce the IPC audit

Generate the controlled files using the [earlier JVM fixture procedure](../2026-11-19-jvm-input/verification.json)
and scripts in the same evidence folder. The scripts expect
`/private/tmp/archscope-jvm-repro/`, or adjust `folder` in a local copy of
`drop-ipc-check.js`. Build the frontend with `npm run build` in the desktop
frontend directory. From the desktop Go app directory, build and run the
existing layout-audit target with an absolute scratch directory and a fresh
test home.

```sh
mkdir -p "$scratch/test-home/Library"
go build -tags production,layoutaudit -o "$scratch/archscope" .
env HOME="$scratch/test-home" \
  ARCHSCOPE_LAYOUT_SCRIPT="$scratch/drop-ipc-check.js" \
  ARCHSCOPE_LAYOUT_OUT="$scratch/drop-ipc.json" \
  "$scratch/archscope"
```

The source change is scoped to the macOS main window. Evidence uses owned input
fixtures and the macOS build described above. Windows and original user files
remain outside these checks.

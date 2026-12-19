# T-613 Windows continuation — 2026-12-19

Baseline `7867187f`; product source remains `55b607a8`. The unchanged
[sixteen-case inventory](remaining.json) distinguishes verified slices from
remaining conditions. All sixteen full cases remain PARTIAL and T-613 PENDING.
Historical PASS/FAIL/INCONCLUSIVE evidence and all numbered task states remain.

## Native Builder results

[amd64](builder-native-amd64.json) and [386](builder-native-386.json) each pass
these selected conditions in fresh production windows with isolated profiles:

- Copy the selected original POST method, URL, editable headers and full body;
  edit/send `t613-edited-raw-한글-😀` and verify all 27 UTF-8 bytes independently.
- Click native Cancel before a delayed reply, observe the closed server
  connection and UI ready state. The first 386 attempt reached its original
  30-second timeout; it is retained separately and is not a Cancel-button pass.
- Show an explicit unsupported-URL error and return to ready without sending
  an origin request. Show HTTP302/Location without automatically following it.
- Select the synthetic upload through the actual Windows file picker. The
  independent MIME parser verifies two ordered parts, Unicode text and all
  65,571 file bytes, including NUL, CR/LF and high bytes. The exact file SHA256
  is `b7bb2da51c231681e8fb0802656cfb78fd78b2f72f4815b2b1372723f25cebab`.
  The override `..\t613-한글.bin` is transmitted as basename `t613-한글.bin`.
- Switch the attached multipart draft to URL-encoded form, edit the formerly
  attached field and send two ordered Unicode values with the proper content
  type. Each final native response is HTTP200 with the expected server marker.
- Preserve all twelve original rows, selected original request/response bodies,
  source file bytes and synthetic upload file bytes.

These requalify current source on both architectures and extend the file size.
The [Nov15 native386 form/multipart fixes and observations](../2026-11-15-windows-conditional/README.md)
remain valid; this is not the first native multipart evidence.

## Native content results

[amd64](content-native-amd64.json) and [386](content-native-386.json) each pass
seven imported response/view combinations: inert formatted HTML, valid 64×32
PNG, invalid PNG, UTF-8 Hex, valid JSON tree, invalid JSON and HTML beyond the
unchanged 65,536-character viewer limit. Native screenshots/accessibility show
the actual image and notices. HTML active/script/resource/form origin requests
remain zero. Hex for `가A` is `ea b0 80 41` with the reconstructed-text offset
notice. The limited HTML displays its partial-content notice while the complete
source file hash stays unchanged. Raster re-encoding and pixel notices remain.

Inputs/readback use the Windows computer-use API from the
[computer-use skill](C:/Users/aurak/.codex/plugins/cache/openai-bundled/computer-use/26.1215.40051/skills/computer-use/SKILL.md).
Authenticated controller open is setup only; no CDP or DOM event injection is
used as UI proof. Public receipts are producer observations and independent
local byte/parser checks, not a different reviewer's acceptance.

## Drag investigation and disposition

The [native comparison](drag-comparison.json) remains INCONCLUSIVE: baseline
gestures and an explicit-copy/drag-over candidate did not populate the draft.
Candidate state regressions and build passed, but the native gesture did not.
The [rejected patch](rejected-copy-effect.patch) is archived and all product
changes are reverted. A later baseline386 gesture also did not create a draft.
Neither a confirmed product cause nor a drag fix is claimed. The restored
frontend state tests and production frontend build pass; product bytes match
source `55b607a8` exactly. No caps, policy or acceptance criteria were relaxed.

## Provenance, cleanup and remaining work

The binaries are the immutable production builds already qualified by the
[memory protocol](../2026-12-19-memory-fetch/memory-protocol.json):

| Architecture | Binary SHA256 |
|---|---|
| amd64 | `6b57411d530661a5ede82f0076fb24cbf79a3b0444fc38c9db8ac0db4755a3ec` |
| 386 | `aa4378c1989a1b2200b1e2edf9c01a6e896cd3144623b9af6ed6ef6cb1af28a2` |

[Harness archive](harness/README.md) contains the actual fixture runners and
independent byte parser. Publishers contain manually observed UI assertions;
running one is not a substitute for observing those conditions. Private
descriptors/tokens, profiles, process identities and raw requests stay local.
[Validation](validation.json), [final audit](verification.json) and
[artifact hashes](artifact-sha256.json) bind the resulting evidence.

[Final cleanup](final-cleanup.json) checks all 23 exact owned app/descendant
identities across both baselines and the rejected candidate: zero remain.
CurrentUser Root ArchScope CAs are zero; actual trust and system-proxy recovery
records are absent. This batch never started capture or changed CA/proxy/security
settings. The owned loopback origins and fixture runners have exited.

The [four original finite memory screens](../2026-12-19-memory-fetch/README.md)
and [actual Chrome HTTPS/proxy restoration](../2026-12-18-http-capture-followup/README.md)
retain their prior scope; they were not repeated in this batch. Exact C++
retaining-owner attribution remains open. Remaining gates include native drag,
physical IME/keyboard/OS-DPI, full original/reference/vendor/client combinations,
transparent/service/proxy-ignoring driver reach, official signed installation,
isolated Windows disk exhaustion/power loss, longer load/idle/resource-pressure
and independent full acceptance. Full method/body/encoding/error/limit matrices
also remain; selected passes do not close their contract cases.

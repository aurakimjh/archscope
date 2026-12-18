# Actual PowerPoint SVG/PNG insertion — 2026-12-18

Installed PowerPoint **16.0.10417.20251** opens a newly created synthetic deck,
inserts the retained Windows amd64/386 chart exports, saves/reopens, and renders
all **28 slides** at 1920x1080. Fourteen SVG pictures remain native graphic
shapes (type28), and fourteen PNG pictures remain picture shapes (type13).
Every original PNG is retained byte-for-byte and all 28 input files are unchanged.
The owned PowerPoint instance closes; no pre-existing Office process or user
document is reused. The raw PPTX stays private because Office can add user
profile metadata. Published PNG samples have no text/EXIF metadata chunks.

Inputs are the actual saved November16 fixtures under
`../2026-11-16-windows-additional/images-{amd64,386}`: samples, bytes, seconds,
milliseconds, microseconds, nanoseconds and unknown. This checks those retained
exports as an Office consumer, not a new ArchScope native Save or every provider.

## SVG rewriting and readback

The first 14-slide probe successfully inserts, saves/reopens and renders all
pictures, but its overly strict byte-identity assertion fails: Office rewrites
SVG syntax. [Initial receipt](initial-byte-identity.json) is preserved as FAIL.
It converts relative bar paths to absolute paths, rounds decimal coordinates,
normalizes paint notation and omits redundant SVG metadata. The byte-identity
failure is not relabeled as an application or semantic rendering failure.

The corrected probe gives each picture its own slide and independently checks
the known synthetic straight-line charts. All unit/text runs, viewports, path
commands and paint match; maximum coordinate rounding is 0.0048 source units,
within the explicit 0.01 source-unit comparison tolerance. This tolerance is
specific to this Office reader; it does not alter any ArchScope data or memory
budget. Wrong-unit and changed-path copies of the private deck are both rejected.
All fourteen PNG placements retain original bytes. Final [Office receipt](final-office.json)
and [validation summary](validation.json) preserve every result and limitation.

The native Office-rendered [microseconds SVG](microseconds-svg-office.png) and
[microseconds PNG](microseconds-png-office.png) show the expected unit glyph,
labels, values and bar on a white slide. This is scoped visual readback, not a
pixel-identity claim or general font/Office certification.

Reproduce from repository root with PowerPoint closed and a fresh directory:

```powershell
pwsh -NoProfile -File scripts/verify-windows-office-images.ps1 -OutputDirectory <new-directory>
python scripts/readback-office-images.py --deck <new-directory>/synthetic-office-images.pptx --source docs/review/evidence/2026-11-16-windows-additional
```

PowerPoint COM and Python's standard library are used. No install, account
dialog, clipboard, macro policy or security setting is automated. A pre-existing
PowerPoint instance causes refusal. Actual ArchScope clipboard paste, editable
Word/Excel/PowerPoint tables, Korean/long-label/large-integer/fraction fixtures,
the full renderer/export/DPI/Office-version matrix and independent acceptance
remain open. T-627 and other numbered states are unchanged.

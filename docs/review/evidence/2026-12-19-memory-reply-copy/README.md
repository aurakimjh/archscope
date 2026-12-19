# Complete imported reply ownership — 2026-12-19

Native qualification pending. No new ordinary memory PASS claimed.

The existing immutable workspace clones only transactions; result metadata, summary, series and auxiliary tables still borrow values from the Wails JSON reply. This candidate structuredClone-s the complete imported reply before dispatch/history retain it, in both offline entry points. It keeps all bodies, metadata, selected ID, Unicode, numbers, annotations and 80 history cards. No manual string normalization or serialization round trip is used. Live capture is unchanged.

The allocator diagnostic locates one retained 1,474,560-byte native buffer per completed import, but does not supply allocation stacks. Response-backed string retention is a hypothesis, not a proven call-stack attribution. This trial includes the preceding loading-lifecycle change. Frontend state regressions and production build pass. Both production binaries are pinned to the declared source commit. The original ordinary harness, fixed conditions and all budgets are unchanged.

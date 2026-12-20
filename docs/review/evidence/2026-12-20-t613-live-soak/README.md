# T-613 Windows live timing and soak

The six-request live fixture used the production desktop on each architecture.
Two owned process instances sent requests through an explicit proxy to the
loopback-only Docker origin. Body capture was disabled. Delayed 200/503,
404, and an upstream disconnect all passed the capture and attribution checks.
Each desktop finalized with six captured and persisted exchanges and zero drops.
[amd64](timing-amd64.json), [386](timing-386.json), [native readback](native-timing.json).

On amd64 the live summary's 5xx filter left two rows. Its observed range and
process-relative offsets matched the retained timestamps. A 350 ms minimum
left one of the two requests and a 350 ms maximum then excluded it. The selected
wait was 352.8 ms upstream and 354.5 ms internally. Errors-only included the
disconnect. URL and process scope narrowed it to one row for the matching
producer and zero rows for the other. The disconnected request showed the
missing-timing label. On 386 the slow URL and a 420 ms minimum selected one
response with 453.3 ms of measured upstream wait.

[Live harness](live-timing.mjs), [origin](timing-origin.mjs),
[cases and producers](timing-cases.mjs).

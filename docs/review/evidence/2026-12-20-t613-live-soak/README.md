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

Both architectures use the maintained 7,200-second Windows soak with the
repository Docker origin, bodies disabled, 128 retained rows, 30-second
checkpoints, minute pause/resume and ten-minute Clear. The first amd64 run
failed during request 108 with `ECONNRESET`. A direct origin request still
succeeded and the controller diagnostic calls failed. The failure does not
locate the cause. The amd64 retry uses a fresh profile and the same conditions.
[First amd64 attempt](soak-amd64-first-attempt.json).

The [independent verifier](verify-long.py) keeps the original WR-02 acceptance
assertions. It takes the build, binary, origin and paths as arguments so the
current run can use a separate loopback port. A control against the archived
7201-second Windows run passed. The current verdict requires the new result
files, native final readback, and store-to-export comparison for both runs.

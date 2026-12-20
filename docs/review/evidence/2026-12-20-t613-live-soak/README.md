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
failed at request index 108 with `ECONNRESET`. A direct origin request still
succeeded and the controller diagnostic calls failed. The rolling store held
all 108 preceding rows in order, complete with HTTP 200. The failed index was
absent from the store. The reset's location remains unresolved. The amd64 retry
completed with a fresh profile under the same conditions.
[First amd64 attempt](soak-amd64-first-attempt.json),
[first attempt store check](first-attempt-store-check.json).

| Observation | Windows amd64 retry | Windows 386 |
|---|---:|---:|
| Elapsed seconds | 7,200.956 | 7,200.635 |
| Requests across all generations | 25,060 | 25,032 |
| Checkpoints | 241 | 241 |
| Pause/resume cycles | 119 | 119 |
| Clear operations | 11 | 11 |
| Captured and persisted in the final generation | 2,088 | 2,088 |
| Reopened retained rows | 128 | 128 |
| Peak sampled root private memory (MiB) | 97.90 | 86.95 |
| Peak sampled process-tree private memory (MiB) | 538.44 | 510.71 |

Every checkpoint confirmed matching capture and persistence counters, correct
pagination, zero drops and a responding window. Each Clear reset the counters,
advanced the generation and was followed by four verified new requests. Both runs
passed the existing 1 GiB root private memory guard. Sampled process-tree
private memory moved from 382.01 to 535.64 MiB on amd64 and from 373.36 to
510.71 MiB on 386. The process-tree readings cover the root and its living
descendants at each sample. Body-inclusive memory and resource-pressure gates
are separate checks. [amd64 samples](soak-amd64.json), [386 samples](soak-386.json).

The [independent verifier](verify-long.py) keeps the original WR-02 acceptance
assertions and passed against the archived 7,201-second run. On the current
build it checked the portable session against the rolling store with the
maintained comparator, including selection, all transaction fields under the
declared policy, and authoritative annotations. These fixtures use default
annotations. Final exports contained only the last 128 requests from the last
generation. [amd64 comparison](readback-amd64.json), [386 comparison](readback-386.json).

Native readback observed running capture, rows after Clear, both windows after
one hour, and both reopened sessions. Each final view displayed 128 of 128
rows and the same selected GET as the independent comparison, with its Raw
target and `HTTP/1.1 200 OK`. The receipt preserves the request indexes and
omits the temporary loopback port. [Native readback](native-soak.json).

The source was `5b2d898d` for both production binaries. The original contract,
memory harness, soak runner, Docker origin and comparator hashes match the
pinned inputs. Fixture processes and the owned origin were stopped after
verification. T-613 remains PENDING under the full acceptance matrix.
[Source hashes](source-hashes.json), [remaining cases](remaining.json).

# Data Dictionary

Each exported CSV row is one trial.

| Field | Meaning |
|---|---|
| `id` | trial ID |
| `at` | completion timestamp |
| `sessionId` | fixed-test/training session ID |
| `moduleId` | `flick`, `micro`, `tracking`, `switch`, `transfer`, `fitts` |
| `mode` | `train` or `test` |
| `correct` | whether trial met the module pass standard |
| `throughput` | Fitts throughput in bits/s |
| `indexDifficulty` | `log2(distance / width + 1)` |
| `movementTime` | movement duration in ms |
| `endpointError` | final click error in pixels |
| `normalizedEndpointError` | endpoint error divided by target width |
| `correctionCount` | direction-change count in cursor path |
| `trackingRms` | RMS cursor-target error for tracking |
| `switchLatency` | median target-to-target latency |
| `transferError` | mean chained target error |
| `accuracy` | trial or sequence accuracy |
| `score` | adaptive difficulty score |
| `difficulty` | current adaptive level |
| `paramLevel` | parameter level |
| `paramWidth` | target width in px |
| `paramDistance` | movement distance in px |
| `paramTargetSpeed` | target speed for tracking |
| `paramCount` | target count for sequence tasks |
| `note` | additional note |

Formal analysis should prioritize `mode=test`.

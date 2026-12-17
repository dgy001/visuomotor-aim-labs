# Movement Execution Experiment Protocol

## Research Question

Can a player improve generic movement execution for aiming without training any specific game map, weapon, or character model?

Movement execution is defined as:

```text
Producing fast cursor movement while preserving endpoint accuracy under changing distance, width, target count, and continuous tracking constraints.
```

## Design

Single-player longitudinal intervention.

Recommended duration: 6 weeks.

- Week 0: tool familiarization + fixed-test baseline.
- Weeks 1-4: adaptive training.
- Week 5: post-test.
- Week 6: retention test after no movement-execution training.

## Fixed-Test Baseline

Complete all six module fixed tests:

1. Flick
2. Micro-adjust
3. Tracking
4. Target switching
5. Transfer analog
6. Fitts law

Each module runs 24 locked trials.

Do not use training-mode scores as formal evidence.

## Training Intervention

Five days per week, 30-40 minutes:

1. `6 min` Flick
2. `6 min` Micro-adjust
3. `8 min` Tracking
4. `6 min` Target switching
5. `6 min` Transfer analog
6. `4 min` Fitts law fixed difficulty exposure

Stop if wrist, forearm, shoulder, or neck pain rises above `3/10`.

## Control Variables

Keep stable:

- mouse, pad, monitor refresh, browser zoom
- chair/desk height
- sensitivity settings
- time of day for fixed tests
- warm-up duration before fixed tests

Invalidate a formal test if:

- sleep was below 6 hours
- hardware changed
- pain was above 3/10
- the player trained hard immediately before testing
- browser zoom or display scaling changed

## Primary Outcomes

| Module | Primary Metric | Direction |
|---|---|---:|
| Flick | throughput with endpoint control | higher |
| Micro-adjust | normalized endpoint error | lower |
| Tracking | tracking RMS | lower |
| Target switching | switch latency with accuracy preserved | lower |
| Transfer analog | transfer error | lower |
| Fitts law | throughput across ID levels | higher |

## Strong Evidence

The player is considered improved when:

- at least 3 primary metrics improve by `>=15%` in fixed tests
- no primary metric regresses by `>=10%`
- accuracy is not traded away for speed
- retention test keeps `>=70%` of the post-test gain

## Failure Modes

- throughput rises but endpoint error rises more
- tracking RMS improves only at low difficulty
- switch latency improves by skipping accuracy
- Fitts law throughput improves only on one distance-width condition
- fatigue causes late-session collapse

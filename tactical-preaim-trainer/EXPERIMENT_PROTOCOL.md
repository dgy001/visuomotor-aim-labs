# Experiment Protocol

## Purpose

Measure generic pre-aiming performance in abstract tactical geometry without game-specific assets, maps, or terminology. The task isolates where a participant looks or holds before contact and how well that hold reduces aim distance once a target appears.

## Conditions

1. **Adaptive Training:** participant completes practice trials until a target duration or trial count is reached. Difficulty adapts after each trial.
2. **Fixed Test:** participant completes the 12 deterministic trials in order. Use this mode for baseline and post-training comparison.

## Trial Flow

1. Route Prior: participant allocates likelihood across visible route candidates.
2. Angle Ordering: participant clicks angle markers in the intended slice order.
3. Hold Selection: participant clicks the planned pre-contact hold point on the canvas.
4. Peek Timing: the app waits for the scenario reveal delay.
5. Contact: the target appears for the scenario peek window; participant clicks the target.
6. Result: the app records one CSV row with trial metrics.

## Recommended Session

- Collect participant ID before starting.
- Run 12 fixed-test trials as baseline.
- Run 10-20 minutes of adaptive training.
- Run a second 12-trial fixed test.
- Export CSV after each block or at the end of the full session.

## Primary Metrics

- **Pre-contact crosshair error:** distance from committed hold point to the eventual target at reveal.
- **Expected aim distance reduction:** neutral-to-target distance minus hold-to-target distance.
- **First-fixation/proxy response time:** time from reveal until the pointer first enters the target fixation proxy radius; if already inside, value is 0 ms.
- **Angle ordering accuracy:** pairwise agreement between participant order and optimal expected-value order.
- **Hold-point value:** probability-weighted geometric coverage value of the selected hold point.
- **False hold rate:** proportion of trials where hold-to-target distance exceeds the scenario coverage radius.
- **Route-prior calibration:** one-trial Brier-derived score, `1 - min(1, brier / 2)`, where higher is better.

## Controls

- Use the same display size and pointing device across pre/post fixed-test blocks when possible.
- Avoid coaching during fixed test blocks.
- Fixed test order should not be changed if comparing participants or repeated sessions.
- Export raw CSV before clearing or restarting the browser tab.

## Notes

This trainer uses proxy measurements, not eye tracking. The first-fixation value is based on pointer position entering a target-centered radius after reveal.

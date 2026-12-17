# Experiment Protocol

## Objective

Measure generic feedback correction performance during a neutral cursor-to-target task. The protocol avoids references to any specific game and uses only geometric targets.

## Environment

- Use the same display, pointer device, browser, and browser zoom for all participants.
- Run full screen or keep the browser window size constant.
- Disable pointer acceleration only if your study normally standardizes it.
- Record participant ID, session tag, device, display refresh rate if known, and any warm-up notes outside the exported CSV.

## Task

Each trial starts at a home zone. The participant presses inside the home zone, launches toward the visible target, then corrects when the target shifts. The trial ends when the pointer stabilizes inside the corrected target or when the timeout/release condition is reached.

## Training Flow

1. Open the app and enter participant and session fields.
2. Select `Adaptive training`.
3. Collect at least 8 warm-up trials.
4. Continue until the participant reaches the consistency stage or a predetermined time limit.
5. Export CSV immediately after the session.

Adaptive stage progression requires four consecutive passing trials. Three misses reduce the adaptive level when possible.

## Fixed Test Flow

1. Complete adaptive familiarization first if the study design allows training.
2. Select `Fixed test` before starting the recorded block.
3. Collect the full 48-trial block.
4. Do not change browser size or pointer settings during the block.
5. Export CSV immediately after the block.

Fixed mode is intended for between-participant comparisons because target direction, shift amplitude, shift side, and shift delay are balanced and non-adaptive.

## Minimum Data Quality Checks

- Exclude trials with `completion_reason` of `released` when the release occurred before a correction response.
- Inspect trials with blank `correction_latency_ms`; these indicate no detected corrective velocity burst.
- Require a minimum trial count per stage before comparing adaptive stage summaries.
- Report device and display conditions with results.

## Primary Outcomes

- Primary endpoint error
- Correction latency
- Correction gain
- Secondary submovement peak speed
- Time to stabilize
- Overshoot rate
- Final error
- Correction variability

## Suggested Reporting

Report fixed-test means, medians, standard deviations, and overshoot rate. For adaptive training, report the highest stage reached, trial count per stage, and rolling correction variability in the consistency stage.

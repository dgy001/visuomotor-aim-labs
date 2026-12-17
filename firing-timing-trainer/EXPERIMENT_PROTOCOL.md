# Experiment Protocol

## Purpose

Measure generic click/firing timing without game-specific assets or mechanics. The protocol estimates timing error, hit-window accuracy, early/late bias, invalid-shot suppression, reaction time, and confidence calibration.

## Setup

1. Use a desktop browser in a quiet environment.
2. Keep display refresh rate, pointing device, pointer sensitivity, and browser zoom constant across sessions.
3. Run the app locally with `start.command` or `python3 -m http.server 8057`.
4. Use **Fixed test** for measurement blocks and **Adaptive** for practice blocks.
5. Export CSV after every block.

## Recommended Session Structure

1. Warm-up: 20 adaptive trials on **Entering hit window**.
2. Baseline timing: 40 fixed trials on **Entering hit window** with a 160 ms window and 200-250 ms jitter.
3. Suppression: 48 fixed trials on **Suppress invalid shots** with 55-70% valid trials.
4. Motion timing: 40 fixed trials on **Moving target timing**.
5. Rhythm disruption: 40 fixed trials on **Rhythm disruption** with 500-700 ms jitter.
6. Decision threshold: 48 fixed trials on **Click decision threshold** with 45-60% valid trials.

Take at least 60 seconds of rest between blocks.

## Adaptive Training Use

Run 30-60 adaptive trials per stage. The trainer narrows the window and increases jitter/speed when recent hit-window accuracy is high and false shots are low. It widens the window when performance drops or invalid shots rise.

Stop adaptive blocks when the stage goal is met or when performance becomes unstable for two consecutive blocks.

## Fixed Test Use

Use identical settings before and after a training period. Do not change hit-window width, jitter, valid percentage, device, browser zoom, or display settings between matched tests.

Suggested pre/post comparison:

- 40 trials per stage.
- Same stage order.
- Same time of day when possible.
- Record notes outside the CSV for fatigue, device changes, or interruptions.

## Primary Metrics

- **Signed timing error**: shot timestamp minus event center for valid timing attempts. Negative means early; positive means late.
- **Hit-window accuracy**: valid trials hit within the configured window divided by all valid trials.
- **Early/late bias**: mean signed timing error and early/late rates for outside-window shots.
- **False shot rate**: trials with a shot that was not a hit divided by all trials.
- **Withheld-shot accuracy**: invalid trials with no shot divided by invalid trials.
- **Reaction time**: shot timestamp minus cue onset.
- **Brier score**: squared error between confidence forecast and whether the trial was valid.

## Exclusion Rules

Exclude a block if:

- Browser tab lost focus during the block.
- The participant changed input device or browser zoom.
- More than 10% of trials were affected by accidental double-clicking or external interruption.
- The wrong stage or mode was used.

Document exclusions in a separate lab note. Do not edit exported CSV rows.

## Reporting

Report stage-level results with trial count, valid trial count, hit-window accuracy, mean signed timing error, mean absolute timing error, false shot rate, withheld-shot accuracy, reaction time, and Brier score when confidence was used.

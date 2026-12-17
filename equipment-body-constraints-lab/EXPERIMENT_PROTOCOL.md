# Experiment Protocol

## Purpose

Use this lab to control and measure equipment and body constraints that can affect esports aiming. The goal is repeatable comparison, not diagnosis, treatment, or medical screening.

## Safety Boundary

- Stop the session if pain is sharp, escalating, unusual, or above your normal baseline.
- Do not use the readiness index to override pain or injury concerns.
- Seek qualified medical guidance for persistent or severe symptoms.
- Treat all body-state scores as subjective experiment notes.

## Variables To Control

Hold these stable unless they are the planned condition:

- Monitor refresh rate, FPS cap, display mode, graphics settings, and latency settings.
- Mouse, mouse skates, mousepad, polling rate, DPI, sensitivity, eDPI, grip tape, and cable or wireless state.
- Desk height, chair height, monitor distance, forearm support, wrist pressure, and posture.
- Warmup length, task selection, session duration, time of day, caffeine, and rest between blocks.

## Baseline Stage

Run at least 5 to 10 valid baseline sessions before drawing conclusions.

Baseline requirements:

- No unplanned hardware changes.
- Warmup at least 5 minutes.
- Main session at least 15 minutes.
- Same task or clearly labeled task family.
- Aim score recorded.
- Pain below high flag threshold.

## Single-Variable Stage

Change one variable only, for example:

- Mouse weight.
- Pad friction.
- DPI or sensitivity.
- Desk height.
- Chair height.
- Forearm support.
- FPS cap or latency setting.

Mark the condition as planned before the session starts. Record exact values and notes. Return to baseline or use counterbalanced ordering when practical.

## Session Flow

1. Fill setup fields before warmup.
2. Record equipment and geometry values before the main task.
3. Log sleep, fatigue before, pain, arousal, and hand stability before the main task.
4. Complete the warmup and main task.
5. Record aim score and post-session fatigue immediately.
6. Save the session and export CSV at the end of a block.

## Stage Goals

- `Map frame and latency notes`: collect refresh, FPS, frame pacing, and input latency notes.
- `Hold stable sensitivity`: keep eDPI within the stability threshold against recent comparable sessions.
- `Reduce fatigue drift`: keep post-minus-pre fatigue drift at or below 1 when possible.
- `Keep discomfort low`: keep all pain fields under 4.
- `Control pressure and arousal`: keep arousal near the usable middle range and hand stability high.
- `Compare planned hardware change`: label the hardware condition before starting and annotate exact changes.

## Validity Rules

The app marks sessions as `valid`, `caution`, or `invalid`.

Invalid comparison signals:

- More than 2 interruptions.
- Pain at 7 or higher.
- Sleep below 3 hours.

Caution signals:

- Duration below 15 minutes.
- Warmup below 5 minutes.
- Any interruption.
- Pain at 4 to 6.9.
- Sleep below 5 hours.
- Fatigue drift above 4.
- Average FPS below 85 percent of refresh rate.
- Hardware changed without a planned condition.
- Aim score missing.

Use caution sessions for context. Use invalid sessions as notes only.

## Metrics

- `readiness_index`: weighted 0 to 100 readiness estimate from sleep, fatigue, pain, arousal, hand stability, hardware change status, pad friction extremes, and FPS.
- `fatigue_drift`: fatigue after minus fatigue before.
- `pain_flags`: body-area watch or high flags at 4 or higher.
- `sleep_correlation`: Pearson correlation between sleep hours and aim score with at least 3 scored sessions.
- `hardware_change_annotation`: generated summary of planned condition or hardware change notes.
- `sensitivity_stability`: current eDPI compared to recent comparable eDPI values for the same profile.
- `session_validity`: whether the session is suitable for comparison.

## Analysis Standard

- Prefer medians or blocks of multiple sessions over single-session changes.
- Do not compare a hardware test session against an invalid baseline.
- Separate readiness from performance: a high readiness index does not guarantee a high score.
- Treat sleep correlation as exploratory until sample size is large and tasks are consistent.
- Keep raw notes. They often explain outliers better than the score does.

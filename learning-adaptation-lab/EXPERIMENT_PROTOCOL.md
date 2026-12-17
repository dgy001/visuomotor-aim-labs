# Experiment Protocol

This protocol is designed for a single player measuring aim learning/adaptation across repeated practice blocks. A block is a short measured unit, usually 5 to 15 minutes, with one condition and one score.

## Principles

- Keep the scoring task consistent inside each comparison.
- Measure before changing cues or sensitivity.
- Separate acquisition, retention, and transfer.
- Record fatigue and pressure instead of treating them as noise.
- Keep at least one delayed retention test away from the main practice session.

## Stage 1: Baseline

Goal: estimate starting performance without coaching changes.

Recommended blocks:

- 3 measured blocks on the primary task.
- Normal sensitivity and normal setup.
- Rest 2 to 5 minutes between blocks.
- Do not include warm-up blocks in the baseline mean unless the experiment is specifically about warm-up.

Stop when the baseline scores are stable enough to define the starting point. If the baseline varies wildly, repeat on another day before interpreting learning.

## Stage 2: Blocked Acquisition

Goal: build a reliable movement map through repeated constraints.

Recommended blocks:

- 6 to 10 blocks.
- One primary variant, repeated.
- Keep target size, distance, movement speed, and weapon/tool constant.

Record the acquisition slope after each day. A positive slope suggests short-term learning, but it does not prove retention.

## Stage 3: Random Practice

Goal: improve retrieval and decision selection under mixed constraints.

Recommended blocks:

- 6 to 10 blocks.
- Mix variants within or across blocks.
- Keep the scoring rubric consistent.

Compare random practice with blocked practice by late acquisition mean, retention loss, and transfer score.

## Stage 4: Variability

Goal: deliberately expose changes in distance, angle, speed, target size, and timing.

Recommended blocks:

- 4 to 8 blocks.
- At least three named task variants.
- Do not let the variants become untracked free play.

The variability index should rise when the player actually practices a broader task distribution.

## Stage 5: Retention

Goal: test what remains after delay.

Recommended blocks:

- 1 to 2 blocks after 24 hours.
- Optional second test after 72 hours.
- Avoid long warm-up immediately before retention measurement.

Retention loss is computed from late acquisition mean to retention mean. Lower loss is better.

## Stage 6: Transfer

Goal: test whether gains move to a related but untrained target.

Recommended blocks:

- 2 to 4 blocks.
- Related but not identical to the trained task.
- Keep the score scale interpretable against baseline and trained performance.

Transfer score estimates how much of the trained improvement appears in the transfer task.

## Stage 7: Warm-Up Effects

Goal: distinguish actual learning from temporary warm-up.

Recommended blocks:

- First cold block.
- Warm-up block.
- First scored block after warm-up.

Log all blocks on the same day with session order and block index. The dashboard estimates the post-warm-up score change when warm-up and later scored rows appear on the same date.

## Stage 8: Fatigue Drift

Goal: quantify performance decay or resilience during longer sessions.

Recommended blocks:

- 3 or more late-session blocks.
- Record fatigue before and after each block on a 0 to 10 scale.
- Keep task and score scale consistent.

Fatigue drift is a slope. Negative values indicate falling score as fatigue/block order rises.

## Stage 9: Sensitivity Shifts

Goal: test adaptation to small sensitivity changes without rewriting the full protocol.

Recommended blocks:

- Compare at least two sensitivity levels.
- Use small changes first, such as baseline, plus or minus 5%.
- Avoid mixing sensitivity tests with fatigue or pressure unless that is the hypothesis.

The app reports the best observed sensitivity level by mean score when at least two levels are logged.

## Stage 10: Pressure Robustness

Goal: estimate performance stability under pressure.

Recommended blocks:

- Low pressure rows at pressure 0 to 3.
- High pressure rows at pressure 7 to 10.
- Use the same task and similar fatigue level for comparison.

Pressure robustness is reported as high-pressure performance relative to low-pressure performance.

## Suggested Minimum Experiment

For a compact two-week run:

- Day 1: baseline, 3 blocks.
- Days 2 to 4: blocked acquisition, 6 blocks total.
- Days 5 to 7: random and variability practice, 6 to 8 blocks total.
- Day 8: retention, 2 blocks.
- Day 9: transfer, 2 blocks.
- Day 10: sensitivity probe, 3 blocks.
- Day 11: fatigue drift, 3 blocks.
- Day 12: pressure robustness, 4 blocks.

Export CSV after each day.

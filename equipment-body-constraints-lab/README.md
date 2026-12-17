# Equipment and Body Constraints Lab

Local static experiment-control app for esports aiming sessions. It logs equipment state, body constraints, planned conditions, readiness, and session validity so aim results can be compared with fewer uncontrolled variables.

This is not a medical diagnostic tool. Pain and fatigue fields are experiment-control signals only.

## Run

Open `index.html` in a browser, or on macOS run:

```sh
./start.command
```

No external dependencies are used. The app is plain HTML, CSS, and JavaScript.

## What It Tracks

- Frame, refresh, FPS, input-latency notes, polling rate, and frame pacing.
- Mouse weight, pad friction, DPI, sensitivity, eDPI, and cm per 360.
- Desk height, chair height, monitor distance, forearm support, elbow angle, wrist pressure, and posture notes.
- Sleep, fatigue before and after, pain flags, pressure or arousal, hand stability, caffeine, and body notes.
- Experimental condition labels, planned condition status, stage goals, task name, target metric, and session outcome.

## Metrics

- `readiness_index`: 0 to 100 score from sleep, fatigue, pain, arousal, hand stability, hardware change state, and FPS stability.
- `fatigue_drift`: post-session fatigue minus pre-session fatigue.
- `pain_flags`: watch or high flags for hand, wrist, arm, and shoulder discomfort at 4 or higher.
- `sleep_correlation`: Pearson correlation between sleep hours and aim score when at least three scored sessions exist.
- `hardware_change_annotation`: compact description of planned or changed equipment conditions.
- `sensitivity_stability`: compares current eDPI with recent comparable sessions for the same profile.
- `session_validity`: valid, caution, or invalid for comparison based on warmup, duration, interruptions, pain, sleep, FPS, unplanned changes, and missing aim score.

## Data Storage

Records are stored in browser `localStorage` under:

```text
equipment_body_constraints_records_v1
```

Draft form state is stored under:

```text
equipment_body_constraints_draft_v1
```

Use `Export CSV` before clearing browser data.

## Offline Analysis

After exporting CSV from the app:

```sh
python3 tools/analyze_constraints_experiment.py path/to/export.csv
```

The analyzer uses only Python standard-library modules and reports readiness, fatigue drift, pain flags, sleep correlation, hardware annotations, sensitivity stability, and validity notes.

## Suggested Workflow

1. Log a baseline week with no intentional hardware or geometry changes.
2. Change one variable at a time, mark it as planned, and keep all other fields stable.
3. Export CSV at the end of each block.
4. Use the Python analyzer for block-level summaries.
5. Treat invalid sessions as notes, not comparison data.

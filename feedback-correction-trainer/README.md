# Feedback Correction Trainer

A dependency-free local static project for training and measuring generic esports-style feedback correction without game-specific assets.

The task uses a neutral cursor-to-target movement: begin in the home zone, launch a primary movement, then correct to a visually shifted target and stabilize. The app logs trial-level metrics for ballistic primary movement, visual feedback correction, secondary submovement speed, endpoint stabilization, overshoot/undershoot recovery, and correction consistency.

## Files

- `index.html` - static application shell.
- `styles.css` - responsive trainer UI and canvas layout.
- `app.js` - task logic, adaptive stages, fixed test mode, metric extraction, and CSV export.
- `EXPERIMENT_PROTOCOL.md` - suggested protocol for repeatable experiments.
- `DATA_DICTIONARY.md` - CSV fields and metric definitions.
- `tools/analyze_feedback_experiment.py` - standard-library CSV summary script.
- `data/session_log_template.csv` - export-compatible header template.
- `start.command` - macOS launcher for a local static server.

## Run Locally

Double-click `start.command`, or run:

```sh
cd /Users/yourname/Desktop/创新班王炸截图/feedback-correction-trainer
python3 -m http.server 8123
```

Then open `http://127.0.0.1:8123`.

The app can also be opened directly from `index.html`, but a local server is closer to browser security behavior used in experiments.

## Modes

Adaptive training advances through six stages after repeated passes:

1. Primary launch
2. Visual feedback correction
3. Secondary submovement speed
4. Endpoint stabilization
5. Overshoot and undershoot recovery
6. Correction consistency

Fixed test mode runs a balanced, non-adaptive set of target directions, visual shift amplitudes, shift sides, and shift delays.

## Export and Analyze

Use `Export CSV` after collecting trials. To summarize an exported file:

```sh
python3 tools/analyze_feedback_experiment.py path/to/export.csv
```

Optional JSON output:

```sh
python3 tools/analyze_feedback_experiment.py path/to/export.csv --json
```

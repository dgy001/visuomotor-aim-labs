# Firing Timing Trainer

A local, static trainer for generic esports-style click timing and firing timing. It uses only geometric stimuli and browser APIs. No game assets, external libraries, build tools, or network services are required.

## Files

- `index.html` - static application shell.
- `styles.css` - responsive UI and canvas presentation.
- `app.js` - trainer logic, adaptive mode, fixed test mode, metrics, and CSV export.
- `EXPERIMENT_PROTOCOL.md` - suggested lab and self-test procedure.
- `DATA_DICTIONARY.md` - exported CSV schema and metric definitions.
- `tools/analyze_timing_experiment.py` - dependency-free CSV analysis script.
- `data/session_log_template.csv` - header-only template matching browser export.
- `start.command` - macOS double-click launcher for a local HTTP server.

## Run Locally

Option 1: double-click `start.command`.

Option 2:

```sh
cd /Users/yourname/Desktop/创新班王炸截图/firing-timing-trainer
python3 -m http.server 8057
```

Then open `http://127.0.0.1:8057/index.html`.

## Trainer Modes

- **Adaptive**: changes hit-window width, jitter, and moving target speed from recent performance. Good for training.
- **Fixed test**: keeps the configured window, jitter, valid-trial probability, and stage constant. Good for measurement.

## Stages

- **Entering hit window**: measures timing around the center of a valid hit window.
- **Suppress invalid shots**: mixes valid and invalid trials to measure false shot suppression.
- **Moving target timing**: moves a geometric target through a timing gate.
- **Rhythm disruption**: adds high jitter to reduce rhythm-only clicking.
- **Click decision threshold**: emphasizes confidence calibration and valid-window decisions.

## Export and Analysis

Use **Export CSV** after a session. Analyze one or more exported CSV files with:

```sh
python3 tools/analyze_timing_experiment.py path/to/session.csv
```

Optional machine-readable summary:

```sh
python3 tools/analyze_timing_experiment.py path/to/session.csv --summary-csv summary.csv
```

## Notes

- Timing is measured with `performance.now()` and exported as milliseconds relative to session start.
- Reaction time is measured from cue onset to shot timestamp.
- Brier score uses the confidence slider as the forecast probability that the current trial will contain a valid window.

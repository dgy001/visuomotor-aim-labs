# Learning Adaptation Lab

A local static tracker for structuring and measuring motor learning/adaptation in esports aim practice. It focuses on experimental records rather than being another aim trainer: each row is a measured practice block with condition, stage, score, sensitivity, fatigue, pressure, and notes.

## Quick Start

Open `index.html` directly in a browser, or double-click `start.command` on macOS to launch a local server.

The app stores records in `localStorage` under `learningAdaptationLab.v1`. Use **Export CSV** regularly if the data matters.

## Files

- `index.html` - static app shell.
- `styles.css` - responsive dashboard styling.
- `app.js` - localStorage, CSV import/export, metrics, protocol progress, and charts.
- `EXPERIMENT_PROTOCOL.md` - recommended experiment structure.
- `DATA_DICTIONARY.md` - CSV fields and metric definitions.
- `data/session_log_template.csv` - import/export compatible template with example rows.
- `tools/analyze_learning_experiment.py` - dependency-free CSV analyzer.
- `start.command` - local launcher for macOS.

## Browser Workflow

1. Enter participant and task context.
2. Keep or adjust the planned practice distribution.
3. Log each measured block after it ends.
4. Review the metric cards and stage progress.
5. Export CSV for backup or offline analysis.

## CLI Analysis

Run:

```sh
python3 tools/analyze_learning_experiment.py data/session_log_template.csv
```

JSON output is available:

```sh
python3 tools/analyze_learning_experiment.py exported_sessions.csv --json
```

## Metric Coverage

The dashboard and Python analyzer compute:

- Acquisition slope
- Retention loss
- Transfer score
- Variability index
- Fatigue drift
- Plateau detection
- Practice distribution compliance
- Warm-up effect
- Sensitivity comparison
- Pressure robustness

## Notes

Use the same primary score scale within an experiment. If your trainer has multiple scoring systems, choose one primary `aim_score` and keep variant names explicit.

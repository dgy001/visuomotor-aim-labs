# Tactical Pre-Aim Trainer

A local, dependency-free static trainer for generic tactical pre-aiming with abstract geometry only. It measures decisions made before a target appears: route priors, angle ordering, hold-point placement, peek timing, and response after contact.

## Run

Open `index.html` directly in a browser, or start a local server:

```sh
./start.command
```

The server uses Python's standard library and serves the project at `http://localhost:4173/` by default.

## Modes

- **Adaptive Training** changes route count, timing windows, target radius, and goal thresholds based on recent performance.
- **Fixed Test** runs 12 deterministic scenarios with no adaptation, suitable for pre/post comparisons.

## Data Export

Use **Export CSV** in the app. Exports include one row per completed trial and the metrics listed in `DATA_DICTIONARY.md`.

## Included Files

- `index.html` - static app shell.
- `styles.css` - responsive UI and canvas styling.
- `app.js` - scenario generation, interaction logic, metrics, CSV export.
- `EXPERIMENT_PROTOCOL.md` - suggested experimental procedure.
- `DATA_DICTIONARY.md` - CSV field definitions.
- `tools/analyze_preaim_experiment.py` - dependency-free CSV summarizer.
- `data/session_log_template.csv` - export header template.
- `start.command` - local server launcher.

## Analyze Exports

```sh
python3 tools/analyze_preaim_experiment.py path/to/preaim_session.csv
python3 tools/analyze_preaim_experiment.py path/to/*.csv --group-by participant_id,mode
```

The analyzer reports central tendencies for pre-contact error, expected aim distance reduction, fixation proxy response time, angle ordering accuracy, hold-point value, false hold rate, and route-prior calibration.

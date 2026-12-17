# Movement Execution Trainer

Game-agnostic trainer and experiment package for movement execution in esports aiming.

It targets:

- flick
- micro-adjust
- tracking
- target switching
- transfer analogs
- Fitts law speed-accuracy tradeoff

The goal is not to click faster in isolation. The goal is to improve movement execution while preserving endpoint accuracy.

## Run

Double-click `start.command`, or run:

```bash
cd /Users/yourname/Desktop/创新班王炸截图/movement-execution-trainer
python3 -m http.server 8767
```

Then open:

```text
http://127.0.0.1:8767
```

## Modes

`Training`: adaptive difficulty using recent effective score.

`Fixed test`: locked trial parameters, 24 rounds per module, used for baselines and progress evidence.

## Primary Metrics

- `throughput`: Fitts throughput in bits/s.
- `indexDifficulty`: `log2(distance / width + 1)`.
- `movementTime`: time from target appearance to click/sequence completion.
- `endpointError`: click distance from target center.
- `normalizedEndpointError`: endpoint error divided by target width.
- `correctionCount`: path direction reversals during movement.
- `trackingRms`: RMS cursor-target distance during tracking.
- `switchLatency`: median time between target acquisitions.
- `transferError`: mean chained-target error for transfer analog.

## Success Criteria

Strong evidence requires fixed-test improvement:

- flick throughput improves by `>=15%` with no endpoint-error regression.
- micro-adjust normalized endpoint error decreases by `>=15%`.
- tracking RMS decreases by `>=15%`.
- switch latency decreases by `>=15%` with accuracy preserved.
- transfer error decreases by `>=15%`.

At least 3 modules must meet the primary criterion, with no module regressing by `>=10%`.

## Analyze Export

Click `Export CSV` in the browser, place the file in `data/`, then run:

```bash
python3 tools/analyze_movement_experiment.py data/your-export.csv --out reports/report.md
```

Formal conclusions should use fixed-test rows, not training-mode best scores.

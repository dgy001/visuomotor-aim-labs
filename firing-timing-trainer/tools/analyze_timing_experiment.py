#!/usr/bin/env python3
"""Analyze exported Firing Timing Trainer CSV files without dependencies."""

from __future__ import annotations

import argparse
import csv
import math
from collections import defaultdict
from pathlib import Path
from statistics import mean
from typing import Dict, Iterable, List, Optional


NUMERIC_FIELDS = {
    "adaptive_level",
    "stage_trial_number",
    "valid_trial",
    "window_ms",
    "jitter_ms",
    "target_speed_px_s",
    "confidence_probability",
    "brier_score",
    "cue_time_ms",
    "event_time_ms",
    "trial_end_time_ms",
    "shot_time_ms",
    "reaction_time_ms",
    "signed_timing_error_ms",
    "absolute_timing_error_ms",
    "in_hit_window",
    "hit",
    "false_shot",
    "withheld",
    "withheld_correct",
    "early",
    "late",
    "target_x_at_shot_px",
    "target_y_at_shot_px",
    "target_distance_px",
    "goal_met_after_trial",
}


def parse_number(value: str) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except ValueError:
        return None


def load_rows(paths: Iterable[Path]) -> List[Dict[str, object]]:
    rows: List[Dict[str, object]] = []
    for path in paths:
        with path.open("r", newline="", encoding="utf-8-sig") as handle:
            reader = csv.DictReader(handle)
            for raw in reader:
                row: Dict[str, object] = dict(raw)
                row["source_file"] = str(path)
                for field in NUMERIC_FIELDS:
                    if field in row:
                        row[field] = parse_number(str(row[field]))
                rows.append(row)
    return rows


def finite(values: Iterable[Optional[float]]) -> List[float]:
    return [value for value in values if value is not None and math.isfinite(value)]


def pct(value: Optional[float]) -> str:
    if value is None or not math.isfinite(value):
        return "--"
    return f"{value * 100:.1f}%"


def ms(value: Optional[float]) -> str:
    if value is None or not math.isfinite(value):
        return "--"
    return f"{value:.1f} ms"


def safe_mean(values: Iterable[Optional[float]]) -> Optional[float]:
    nums = finite(values)
    return mean(nums) if nums else None


def metric_rate(numerator: int, denominator: int) -> Optional[float]:
    return numerator / denominator if denominator else None


def summarize(rows: List[Dict[str, object]]) -> Dict[str, object]:
    total = len(rows)
    valid = [row for row in rows if row.get("valid_trial") == 1]
    invalid = [row for row in rows if row.get("valid_trial") == 0]
    hits = [row for row in rows if row.get("hit") == 1]
    false_shots = [row for row in rows if row.get("false_shot") == 1]
    withheld_correct = [row for row in rows if row.get("withheld_correct") == 1]
    early = [row for row in rows if row.get("early") == 1]
    late = [row for row in rows if row.get("late") == 1]
    outside = len(early) + len(late)

    valid_shot_rows = [row for row in valid if row.get("shot_time_ms") is not None]

    return {
        "trials": total,
        "valid_trials": len(valid),
        "invalid_trials": len(invalid),
        "hit_window_accuracy": metric_rate(len([row for row in valid if row.get("hit") == 1]), len(valid)),
        "false_shot_rate": metric_rate(len(false_shots), total),
        "withheld_accuracy": metric_rate(len(withheld_correct), len(invalid)),
        "mean_signed_error_ms": safe_mean(row.get("signed_timing_error_ms") for row in valid_shot_rows),
        "mean_abs_error_ms": safe_mean(row.get("absolute_timing_error_ms") for row in valid_shot_rows),
        "mean_reaction_ms": safe_mean(row.get("reaction_time_ms") for row in rows),
        "mean_brier": safe_mean(row.get("brier_score") for row in rows),
        "early_rate": metric_rate(len(early), outside),
        "late_rate": metric_rate(len(late), outside),
        "shots": len([row for row in rows if row.get("shot_time_ms") is not None]),
    }


def group_rows(rows: List[Dict[str, object]]) -> Dict[str, List[Dict[str, object]]]:
    groups: Dict[str, List[Dict[str, object]]] = defaultdict(list)
    groups["overall"] = rows
    for row in rows:
        stage_id = str(row.get("stage_id") or "unknown-stage")
        groups[f"stage:{stage_id}"].append(row)
    return groups


def print_summary(name: str, metrics: Dict[str, object]) -> None:
    print(f"\n{name}")
    print("-" * len(name))
    print(f"trials: {metrics['trials']}")
    print(f"valid trials: {metrics['valid_trials']}")
    print(f"invalid trials: {metrics['invalid_trials']}")
    print(f"shots: {metrics['shots']}")
    print(f"hit-window accuracy: {pct(metrics['hit_window_accuracy'])}")
    print(f"false shot rate: {pct(metrics['false_shot_rate'])}")
    print(f"withheld-shot accuracy: {pct(metrics['withheld_accuracy'])}")
    print(f"mean signed timing error: {ms(metrics['mean_signed_error_ms'])}")
    print(f"mean absolute timing error: {ms(metrics['mean_abs_error_ms'])}")
    print(f"mean reaction time: {ms(metrics['mean_reaction_ms'])}")
    brier = metrics["mean_brier"]
    print(f"mean Brier score: {brier:.4f}" if isinstance(brier, float) else "mean Brier score: --")
    print(f"early rate: {pct(metrics['early_rate'])}")
    print(f"late rate: {pct(metrics['late_rate'])}")


def write_summary_csv(path: Path, summaries: Dict[str, Dict[str, object]]) -> None:
    fields = [
        "group",
        "trials",
        "valid_trials",
        "invalid_trials",
        "shots",
        "hit_window_accuracy",
        "false_shot_rate",
        "withheld_accuracy",
        "mean_signed_error_ms",
        "mean_abs_error_ms",
        "mean_reaction_ms",
        "mean_brier",
        "early_rate",
        "late_rate",
    ]
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for group, metrics in summaries.items():
            row = {"group": group}
            row.update(metrics)
            writer.writerow(row)


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze Firing Timing Trainer CSV exports.")
    parser.add_argument("csv_files", nargs="+", type=Path, help="One or more exported session CSV files.")
    parser.add_argument("--summary-csv", type=Path, help="Optional output CSV for grouped summary metrics.")
    args = parser.parse_args()

    missing = [str(path) for path in args.csv_files if not path.exists()]
    if missing:
        parser.error(f"missing file(s): {', '.join(missing)}")

    rows = load_rows(args.csv_files)
    if not rows:
        print("No trial rows found.")
        return 0

    summaries = {name: summarize(group) for name, group in group_rows(rows).items()}
    for name, metrics in summaries.items():
        print_summary(name, metrics)

    if args.summary_csv:
        write_summary_csv(args.summary_csv, summaries)
        print(f"\nWrote {args.summary_csv}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

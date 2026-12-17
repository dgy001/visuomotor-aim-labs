#!/usr/bin/env python3
"""Summarize Feedback Correction Trainer CSV exports."""

from __future__ import annotations

import argparse
import csv
import json
import math
import statistics
from collections import defaultdict
from pathlib import Path
from typing import Any


METRIC_COLUMNS = [
    "primary_endpoint_error_px",
    "correction_latency_ms",
    "correction_gain",
    "secondary_submovement_peak_speed_px_s",
    "time_to_stabilize_ms",
    "overshoot_rate",
    "final_error_px",
    "correction_variability_gain_sd",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Analyze Feedback Correction Trainer CSV exports.")
    parser.add_argument("csv_path", type=Path, help="Path to an exported session CSV.")
    parser.add_argument("--json", action="store_true", help="Print JSON instead of a text report.")
    return parser.parse_args()


def load_rows(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def as_float(value: str | None) -> float | None:
    if value is None or value == "":
        return None
    try:
        parsed = float(value)
    except ValueError:
        return None
    if math.isfinite(parsed):
        return parsed
    return None


def summarize_values(values: list[float]) -> dict[str, Any]:
    if not values:
        return {"n": 0, "mean": None, "median": None, "sd": None, "min": None, "max": None}
    return {
        "n": len(values),
        "mean": statistics.fmean(values),
        "median": statistics.median(values),
        "sd": statistics.stdev(values) if len(values) > 1 else 0.0,
        "min": min(values),
        "max": max(values),
    }


def summarize_rows(rows: list[dict[str, str]]) -> dict[str, Any]:
    by_stage: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        stage_name = row.get("stage_name") or row.get("stage_id") or "unknown"
        by_stage[stage_name].append(row)

    result: dict[str, Any] = {
        "trial_count": len(rows),
        "session_ids": sorted({row.get("session_id", "") for row in rows if row.get("session_id")}),
        "participant_ids": sorted({row.get("participant_id", "") for row in rows if row.get("participant_id")}),
        "overall": summarize_metric_block(rows),
        "by_stage": {},
    }

    for stage_name, stage_rows in sorted(by_stage.items()):
        result["by_stage"][stage_name] = summarize_metric_block(stage_rows)

    return result


def summarize_metric_block(rows: list[dict[str, str]]) -> dict[str, Any]:
    block: dict[str, Any] = {"trial_count": len(rows), "metrics": {}}
    for column in METRIC_COLUMNS:
        values = [parsed for parsed in (as_float(row.get(column)) for row in rows) if parsed is not None]
        block["metrics"][column] = summarize_values(values)

    pass_values = [as_float(row.get("pass")) for row in rows]
    pass_clean = [value for value in pass_values if value is not None]
    overshoot_flags = [as_float(row.get("overshoot_flag")) for row in rows]
    overshoot_clean = [value for value in overshoot_flags if value is not None]
    undershoot_flags = [as_float(row.get("undershoot_flag")) for row in rows]
    undershoot_clean = [value for value in undershoot_flags if value is not None]

    block["pass_rate"] = statistics.fmean(pass_clean) if pass_clean else None
    block["overshoot_flag_rate"] = statistics.fmean(overshoot_clean) if overshoot_clean else None
    block["undershoot_flag_rate"] = statistics.fmean(undershoot_clean) if undershoot_clean else None
    return block


def format_value(value: Any) -> str:
    if value is None:
        return "n/a"
    if isinstance(value, float):
        return f"{value:.3f}"
    return str(value)


def print_text_report(summary: dict[str, Any]) -> None:
    print("Feedback Correction Experiment Summary")
    print(f"Trials: {summary['trial_count']}")
    if summary["participant_ids"]:
        print(f"Participants: {', '.join(summary['participant_ids'])}")
    if summary["session_ids"]:
        print(f"Sessions: {', '.join(summary['session_ids'])}")

    print_block("Overall", summary["overall"])
    for stage_name, block in summary["by_stage"].items():
        print_block(stage_name, block)


def print_block(title: str, block: dict[str, Any]) -> None:
    print()
    print(title)
    print("-" * len(title))
    print(f"Trials: {block['trial_count']}")
    print(f"Pass rate: {format_value(block['pass_rate'])}")
    print(f"Overshoot flag rate: {format_value(block['overshoot_flag_rate'])}")
    print(f"Undershoot flag rate: {format_value(block['undershoot_flag_rate'])}")
    for metric, stats in block["metrics"].items():
        print(
            f"{metric}: n={stats['n']} "
            f"mean={format_value(stats['mean'])} "
            f"median={format_value(stats['median'])} "
            f"sd={format_value(stats['sd'])}"
        )


def main() -> int:
    args = parse_args()
    rows = load_rows(args.csv_path)
    summary = summarize_rows(rows)
    if args.json:
        print(json.dumps(summary, indent=2, sort_keys=True))
    else:
        print_text_report(summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

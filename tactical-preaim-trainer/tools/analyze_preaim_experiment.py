#!/usr/bin/env python3
"""Summarize Tactical Pre-Aim Trainer CSV exports without external dependencies."""

from __future__ import annotations

import argparse
import csv
import glob
import math
import statistics
from collections import defaultdict
from pathlib import Path
from typing import Dict, Iterable, List, Sequence, Tuple


METRIC_FIELDS = [
    "pre_contact_crosshair_error_px",
    "expected_aim_distance_reduction_px",
    "expected_aim_distance_reduction_pct",
    "first_fixation_proxy_response_time_ms",
    "response_time_ms",
    "angle_order_accuracy",
    "hold_point_value",
    "false_hold",
    "route_prior_brier",
    "route_prior_calibration",
    "hit",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Summarize pre-aim experiment CSV files.")
    parser.add_argument("csv_files", nargs="+", help="CSV export path(s). Glob patterns are accepted.")
    parser.add_argument(
        "--group-by",
        default="mode",
        help="Comma-separated grouping columns. Use 'all' for one aggregate. Default: mode.",
    )
    parser.add_argument("--csv", action="store_true", help="Emit summary as CSV instead of aligned text.")
    return parser.parse_args()


def expand_paths(patterns: Sequence[str]) -> List[Path]:
    paths: List[Path] = []
    for pattern in patterns:
      matches = glob.glob(pattern)
      if matches:
          paths.extend(Path(match) for match in matches)
      else:
          paths.append(Path(pattern))
    return sorted(dict.fromkeys(paths))


def read_rows(paths: Iterable[Path]) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    for path in paths:
        if not path.exists():
            raise FileNotFoundError(path)
        with path.open("r", newline="", encoding="utf-8-sig") as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                if any((value or "").strip() for value in row.values()):
                    row["_source_file"] = str(path)
                    rows.append(row)
    return rows


def as_float(row: Dict[str, str], field: str) -> float | None:
    value = (row.get(field) or "").strip()
    if value == "":
        return None
    try:
        number = float(value)
    except ValueError:
        return None
    if math.isnan(number):
        return None
    return number


def group_key(row: Dict[str, str], group_fields: Sequence[str]) -> Tuple[str, ...]:
    if not group_fields:
        return ("all",)
    return tuple((row.get(field) or "").strip() or "NA" for field in group_fields)


def summarize(rows: Sequence[Dict[str, str]], group_fields: Sequence[str]) -> List[Dict[str, str]]:
    groups: Dict[Tuple[str, ...], List[Dict[str, str]]] = defaultdict(list)
    for row in rows:
        groups[group_key(row, group_fields)].append(row)

    summaries: List[Dict[str, str]] = []
    for key in sorted(groups):
        group_rows = groups[key]
        summary: Dict[str, str] = {}
        if group_fields:
            for field, value in zip(group_fields, key):
                summary[field] = value
        else:
            summary["group"] = "all"
        summary["n_trials"] = str(len(group_rows))

        for field in METRIC_FIELDS:
            values = [value for value in (as_float(row, field) for row in group_rows) if value is not None]
            if not values:
                summary[field + "_mean"] = ""
                summary[field + "_median"] = ""
                summary[field + "_sd"] = ""
                continue
            summary[field + "_mean"] = format_number(statistics.fmean(values))
            summary[field + "_median"] = format_number(statistics.median(values))
            summary[field + "_sd"] = format_number(statistics.pstdev(values) if len(values) > 1 else 0.0)

        summaries.append(summary)
    return summaries


def format_number(value: float) -> str:
    return f"{value:.4f}".rstrip("0").rstrip(".")


def print_text(summaries: Sequence[Dict[str, str]], group_fields: Sequence[str]) -> None:
    if not summaries:
        print("No trial rows found.")
        return

    label_fields = list(group_fields) if group_fields else ["group"]
    display_fields = label_fields + [
        "n_trials",
        "pre_contact_crosshair_error_px_mean",
        "expected_aim_distance_reduction_pct_mean",
        "first_fixation_proxy_response_time_ms_mean",
        "angle_order_accuracy_mean",
        "hold_point_value_mean",
        "false_hold_mean",
        "route_prior_calibration_mean",
        "hit_mean",
    ]
    widths = {
        field: max(len(field), *(len(summary.get(field, "")) for summary in summaries))
        for field in display_fields
    }
    print("  ".join(field.ljust(widths[field]) for field in display_fields))
    print("  ".join("-" * widths[field] for field in display_fields))
    for summary in summaries:
        print("  ".join(summary.get(field, "").ljust(widths[field]) for field in display_fields))


def print_csv(summaries: Sequence[Dict[str, str]]) -> None:
    if not summaries:
        return
    fields: List[str] = []
    for summary in summaries:
        for field in summary:
            if field not in fields:
                fields.append(field)
    writer = csv.DictWriter(__import__("sys").stdout, fieldnames=fields)
    writer.writeheader()
    writer.writerows(summaries)


def main() -> int:
    args = parse_args()
    group_fields = [] if args.group_by.strip().lower() == "all" else [
        field.strip() for field in args.group_by.split(",") if field.strip()
    ]
    rows = read_rows(expand_paths(args.csv_files))
    summaries = summarize(rows, group_fields)
    if args.csv:
        print_csv(summaries)
    else:
        print_text(summaries, group_fields)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Analyze exported CSV from the attention target-selection trainer."""

from __future__ import annotations

import argparse
import csv
import math
import statistics
from collections import defaultdict
from pathlib import Path


MODULES = ["priority", "suppression", "switching", "top3", "threshold"]


def parse_float(value: str) -> float | None:
    if value == "" or value is None:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def mean(values: list[float]) -> float:
    return sum(values) / len(values) if values else math.nan


def median(values: list[float]) -> float:
    return statistics.median(values) if values else math.nan


def pct(value: float) -> str:
    return "--" if math.isnan(value) else f"{value * 100:.1f}%"


def num(value: float) -> str:
    return "--" if math.isnan(value) else f"{value:.3f}"


def load_records(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as fh:
        return list(csv.DictReader(fh))


def assessment_sessions(records: list[dict[str, str]]) -> list[dict]:
    groups: dict[str, list[dict[str, str]]] = defaultdict(list)
    for record in records:
        if record.get("assessment") == "1":
            groups[record["sessionId"]].append(record)

    sessions = []
    for session_id, rows in groups.items():
        scores = [parse_float(row.get("score", "")) for row in rows]
        scores = [value for value in scores if value is not None]
        correct = [parse_float(row.get("correct", "")) for row in rows]
        correct = [value for value in correct if value is not None]
        rts = [parse_float(row.get("rt", "")) for row in rows]
        rts = [value for value in rts if value is not None]
        sessions.append(
            {
                "session_id": session_id,
                "session_type": rows[0].get("sessionType", ""),
                "timestamp": rows[0].get("timestamp", ""),
                "rows": rows,
                "trials": len(rows),
                "composite": mean(scores),
                "accuracy": mean(correct),
                "median_rt": median(rts),
            }
        )
    return sorted(sessions, key=lambda item: item["timestamp"])


def aggregate_type(sessions: list[dict], session_type: str) -> dict | None:
    picked = [session for session in sessions if session["session_type"] == session_type]
    if not picked:
        return None
    return {
        "session_type": session_type,
        "sessions": len(picked),
        "trials": sum(session["trials"] for session in picked),
        "composite": mean([session["composite"] for session in picked]),
        "accuracy": mean([session["accuracy"] for session in picked]),
        "median_rt": median([session["median_rt"] for session in picked if not math.isnan(session["median_rt"])]),
        "rows": [row for session in picked for row in session["rows"]],
    }


def rate(rows: list[dict[str, str]], key: str, module: str | None = None) -> float:
    selected = rows
    if module:
        selected = [row for row in rows if row.get("moduleKey") == module]
    if not selected:
        return math.nan
    values = [parse_float(row.get(key, "")) for row in selected]
    values = [value for value in values if value is not None]
    return mean(values)


def module_table(summary: dict) -> list[tuple[str, float, float, float]]:
    rows = []
    for module in MODULES:
        module_rows = [row for row in summary["rows"] if row.get("moduleKey") == module]
        scores = [parse_float(row.get("score", "")) for row in module_rows]
        scores = [value for value in scores if value is not None]
        correct = [parse_float(row.get("correct", "")) for row in module_rows]
        correct = [value for value in correct if value is not None]
        rts = [parse_float(row.get("rt", "")) for row in module_rows]
        rts = [value for value in rts if value is not None]
        rows.append((module, mean(scores), mean(correct), median(rts)))
    return rows


def print_summary(label: str, summary: dict | None) -> None:
    if not summary:
        print(f"{label}: missing")
        return
    print(f"{label}:")
    print(f"  sessions: {summary['sessions']}")
    print(f"  trials: {summary['trials']}")
    print(f"  composite: {num(summary['composite'])}")
    print(f"  accuracy: {pct(summary['accuracy'])}")
    print(f"  median_rt: {num(summary['median_rt'])} ms")
    print("  module scores:")
    for module, score, acc, rt in module_table(summary):
        print(f"    {module:11s} score={num(score)} acc={pct(acc)} rt={num(rt)}ms")


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze attention target-selection experiment CSV.")
    parser.add_argument("csv_file", type=Path)
    args = parser.parse_args()

    records = load_records(args.csv_file)
    sessions = assessment_sessions(records)
    baseline = aggregate_type(sessions, "baseline")
    post = aggregate_type(sessions, "post")
    retention = aggregate_type(sessions, "retention")

    print_summary("baseline", baseline)
    print_summary("post", post)
    print_summary("retention", retention)

    if not baseline or not post:
        print("\nConclusion: need both baseline and post assessment batteries.")
        return 0

    delta = post["composite"] - baseline["composite"]
    relative = delta / baseline["composite"] if baseline["composite"] else math.nan
    baseline_fa = rate(baseline["rows"], "falseAlarm")
    post_fa = rate(post["rows"], "falseAlarm")
    baseline_lure = rate(baseline["rows"], "lureClick", "suppression")
    post_lure = rate(post["rows"], "lureClick", "suppression")

    print("\npre-post change:")
    print(f"  composite delta: {num(delta)} ({pct(relative)})")
    print(f"  false alarm change: {pct(post_fa - baseline_fa)}")
    print(f"  lure error change: {pct(post_lure - baseline_lure)}")

    success = relative >= 0.08 and (post_fa - baseline_fa) <= 0.05 and (post_lure - baseline_lure) <= 0.05
    if retention:
        retained = retention["composite"] - baseline["composite"]
        success = success and retained >= delta * 0.5
        print(f"  retained delta: {num(retained)}")

    print("\nConclusion:", "PASS" if success else "NOT YET")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

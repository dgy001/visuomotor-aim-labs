#!/usr/bin/env python3
"""Analyze Equipment and Body Constraints Lab CSV exports.

The script uses only the Python standard library. It is meant for exported
session logs, not for medical diagnosis or treatment decisions.
"""

from __future__ import annotations

import argparse
import csv
import math
from collections import Counter
from pathlib import Path
from statistics import mean, median
from typing import Iterable


PAIN_FIELDS = ("pain_hand", "pain_wrist", "pain_arm", "pain_shoulder")


def parse_float(row: dict[str, str], key: str) -> float | None:
    value = row.get(key, "")
    if value is None or str(value).strip() == "":
        return None
    try:
        return float(value)
    except ValueError:
        return None


def parse_bool(row: dict[str, str], key: str) -> bool:
    return str(row.get(key, "")).strip().lower() in {"1", "true", "yes", "y"}


def clamp(value: float, low: float, high: float) -> float:
    return min(max(value, low), high)


def pearson(points: Iterable[tuple[float, float]]) -> float | None:
    values = list(points)
    if len(values) < 3:
        return None
    xs = [item[0] for item in values]
    ys = [item[1] for item in values]
    mean_x = mean(xs)
    mean_y = mean(ys)
    numerator = sum((x - mean_x) * (y - mean_y) for x, y in values)
    denom_x = math.sqrt(sum((x - mean_x) ** 2 for x in xs))
    denom_y = math.sqrt(sum((y - mean_y) ** 2 for y in ys))
    if denom_x == 0 or denom_y == 0:
        return None
    return numerator / (denom_x * denom_y)


def max_pain(row: dict[str, str]) -> float:
    values = [parse_float(row, field) or 0.0 for field in PAIN_FIELDS]
    return max(values)


def fallback_fatigue_drift(row: dict[str, str]) -> float | None:
    before = parse_float(row, "fatigue_before")
    after = parse_float(row, "fatigue_after")
    if before is None or after is None:
        return None
    return after - before


def fallback_readiness(row: dict[str, str]) -> float | None:
    sleep_hours = parse_float(row, "sleep_hours")
    fatigue = parse_float(row, "fatigue_before")
    hand_stability = parse_float(row, "hand_stability")
    if sleep_hours is None or fatigue is None or hand_stability is None:
        return None

    sleep_quality = parse_float(row, "sleep_quality") or 3.0
    pain = max_pain(row)
    arousal = parse_float(row, "pressure_arousal") or 5.0
    refresh_hz = parse_float(row, "refresh_hz") or 0.0
    fps = parse_float(row, "average_fps") or 0.0
    friction = parse_float(row, "pad_friction") or 5.0

    sleep_score = clamp(sleep_hours / 8.0, 0.0, 1.0) * 65 + clamp(sleep_quality / 5.0, 0.0, 1.0) * 35
    fatigue_score = clamp(100 - fatigue * 10, 0, 100)
    pain_score = clamp(100 - pain * 13, 0, 100)
    arousal_score = clamp(100 - abs(arousal - 5) * 15, 0, 100)
    hand_score = clamp(hand_stability * 10, 0, 100)
    friction_penalty = 10 if friction < 2 or friction > 8 else 0
    hardware_score = clamp((78 if parse_bool(row, "hardware_changed") else 100) - friction_penalty, 0, 100)
    fps_score = clamp((fps / (refresh_hz * 0.95)) * 100, 0, 100) if refresh_hz > 0 and fps > 0 else 75

    score = (
        sleep_score * 0.22
        + fatigue_score * 0.22
        + pain_score * 0.18
        + arousal_score * 0.14
        + hand_score * 0.14
        + hardware_score * 0.06
        + fps_score * 0.04
    )
    return round(clamp(score, 0, 100), 1)


def fallback_validity(row: dict[str, str]) -> tuple[str, str]:
    reasons: list[str] = []
    status = "valid"

    def caution(reason: str) -> None:
        nonlocal status
        if status == "valid":
            status = "caution"
        reasons.append(reason)

    def invalid(reason: str) -> None:
        nonlocal status
        status = "invalid"
        reasons.append(reason)

    duration = parse_float(row, "duration_min") or 0.0
    warmup = parse_float(row, "warmup_min") or 0.0
    interruptions = parse_float(row, "interruptions") or 0.0
    sleep = parse_float(row, "sleep_hours") or 0.0
    drift = fallback_fatigue_drift(row)
    pain = max_pain(row)
    refresh_hz = parse_float(row, "refresh_hz") or 0.0
    fps = parse_float(row, "average_fps") or 0.0

    if duration < 15:
        caution("duration under 15 min")
    if warmup < 5:
        caution("warmup under 5 min")
    if interruptions > 2:
        invalid("more than 2 interruptions")
    elif interruptions > 0:
        caution("interrupted")
    if pain >= 7:
        invalid("high discomfort logged")
    elif pain >= 4:
        caution("discomfort watch flag")
    if 0 < sleep < 3:
        invalid("sleep under 3 h")
    elif 0 < sleep < 5:
        caution("sleep under 5 h")
    if drift is not None and drift > 4:
        caution("fatigue drift over 4")
    if refresh_hz > 0 and fps > 0 and fps < refresh_hz * 0.85:
        caution("average FPS below 85% of refresh")
    if parse_bool(row, "hardware_changed") and not parse_bool(row, "condition_planned"):
        caution("unplanned hardware change")
    if parse_float(row, "aim_score") is None:
        caution("aim score missing")

    return status, "; ".join(reasons) if reasons else "valid for comparison"


def metric_float(row: dict[str, str], key: str) -> float | None:
    value = parse_float(row, key)
    if value is not None:
        return value
    if key == "readiness_index":
        return fallback_readiness(row)
    if key == "fatigue_drift":
        return fallback_fatigue_drift(row)
    if key == "max_pain":
        return max_pain(row)
    if key == "edpi":
        dpi = parse_float(row, "dpi")
        sensitivity = parse_float(row, "sensitivity")
        if dpi is not None and sensitivity is not None:
            return dpi * sensitivity
    return None


def validity_for(row: dict[str, str]) -> tuple[str, str]:
    status = row.get("session_validity", "").strip()
    reasons = row.get("validity_reasons", "").strip()
    if status:
        return status, reasons or "no validity reason supplied"
    return fallback_validity(row)


def summarize(path: Path) -> str:
    with path.open("r", newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))

    lines: list[str] = []
    lines.append(f"File: {path}")
    lines.append(f"Records: {len(rows)}")

    if not rows:
        lines.append("No session rows found.")
        return "\n".join(lines)

    validity_values = [validity_for(row)[0] for row in rows]
    lines.append("")
    lines.append("Session validity:")
    for status, count in Counter(validity_values).most_common():
        lines.append(f"  {status}: {count}")

    readiness = [value for row in rows if (value := metric_float(row, "readiness_index")) is not None]
    if readiness:
        lines.append("")
        lines.append(
            "Readiness index: "
            f"mean={mean(readiness):.1f}, median={median(readiness):.1f}, "
            f"min={min(readiness):.1f}, max={max(readiness):.1f}"
        )

    drifts = [value for row in rows if (value := metric_float(row, "fatigue_drift")) is not None]
    if drifts:
        high_drift = sum(1 for value in drifts if value > 2)
        lines.append("")
        lines.append(f"Fatigue drift: mean={mean(drifts):.2f}, median={median(drifts):.2f}, high_drift_gt_2={high_drift}")

    pain_rows = []
    for row in rows:
      pain_value = metric_float(row, "max_pain")
      if pain_value is not None and pain_value >= 4:
          pain_rows.append((row.get("session_id", ""), pain_value, row.get("pain_flags", "")))
    lines.append("")
    lines.append("Pain flags:")
    if pain_rows:
        for session_id, pain_value, flags in pain_rows[:20]:
            label = session_id or "(no session_id)"
            lines.append(f"  {label}: max_pain={pain_value:.1f}; {flags or 'flag from raw pain values'}")
        if len(pain_rows) > 20:
            lines.append(f"  ... {len(pain_rows) - 20} more")
    else:
        lines.append("  none at 4 or higher")

    sleep_points = []
    for row in rows:
        sleep = parse_float(row, "sleep_hours")
        score = parse_float(row, "aim_score")
        if sleep is not None and score is not None:
            sleep_points.append((sleep, score))
    sleep_r = pearson(sleep_points)
    lines.append("")
    lines.append("Sleep correlation:")
    if sleep_r is None:
        lines.append(f"  unavailable, n={len(sleep_points)} scored sessions")
    else:
        lines.append(f"  Pearson r={sleep_r:.3f}, n={len(sleep_points)}")

    hardware_rows = [
        row for row in rows
        if parse_bool(row, "hardware_changed") or row.get("hardware_change_annotation", "").strip()
    ]
    lines.append("")
    lines.append("Hardware-change annotations:")
    if hardware_rows:
        for row in hardware_rows[:20]:
            session_id = row.get("session_id", "") or "(no session_id)"
            annotation = row.get("hardware_change_annotation", "").strip()
            if not annotation:
                annotation = row.get("hardware_change_notes", "").strip() or row.get("condition_label", "").strip()
            lines.append(f"  {session_id}: {annotation or 'hardware_changed=true'}")
        if len(hardware_rows) > 20:
            lines.append(f"  ... {len(hardware_rows) - 20} more")
    else:
        lines.append("  none")

    stability_values = [row.get("sensitivity_stability", "").strip() or "not_calculated" for row in rows]
    edpi_values = [value for row in rows if (value := metric_float(row, "edpi")) is not None]
    lines.append("")
    lines.append("Sensitivity stability:")
    for status, count in Counter(stability_values).most_common():
        lines.append(f"  {status}: {count}")
    if edpi_values:
        lines.append(f"  eDPI median={median(edpi_values):.3f}, min={min(edpi_values):.3f}, max={max(edpi_values):.3f}")

    caution_or_invalid = [
        (row.get("session_id", "") or "(no session_id)", *validity_for(row))
        for row in rows
        if validity_for(row)[0] != "valid"
    ]
    lines.append("")
    lines.append("Validity notes:")
    if caution_or_invalid:
        for session_id, status, reasons in caution_or_invalid[:20]:
            lines.append(f"  {session_id}: {status}; {reasons}")
        if len(caution_or_invalid) > 20:
            lines.append(f"  ... {len(caution_or_invalid) - 20} more")
    else:
        lines.append("  all rows valid")

    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze exported Equipment and Body Constraints Lab CSV data.")
    parser.add_argument("csv_path", type=Path, help="Path to a CSV export or session log.")
    args = parser.parse_args()

    if not args.csv_path.exists():
        raise SystemExit(f"CSV file not found: {args.csv_path}")

    print(summarize(args.csv_path))


if __name__ == "__main__":
    main()

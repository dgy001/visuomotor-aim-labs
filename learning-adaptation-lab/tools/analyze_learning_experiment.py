#!/usr/bin/env python3
"""Analyze Learning Adaptation Lab CSV exports without external dependencies."""

from __future__ import annotations

import argparse
import csv
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean
from typing import Dict, Iterable, List, Optional, Sequence, Tuple


CONDITIONS = [
    "baseline",
    "blocked",
    "random",
    "variable",
    "retention",
    "transfer",
    "warmup",
    "fatigue",
    "sensitivity",
    "pressure",
]

DEFAULT_TARGETS = {
    "baseline": 10.0,
    "blocked": 25.0,
    "random": 20.0,
    "variable": 15.0,
    "retention": 10.0,
    "transfer": 10.0,
    "warmup": 4.0,
    "fatigue": 3.0,
    "sensitivity": 1.0,
    "pressure": 2.0,
}

ACQUISITION_CONDITIONS = {"blocked", "random", "variable", "sensitivity"}


def parse_float(value: object) -> Optional[float]:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        number = float(text)
    except ValueError:
        return None
    if math.isfinite(number):
        return number
    return None


def score_value(row: Dict[str, str]) -> Optional[float]:
    score = parse_float(row.get("aim_score"))
    if score is not None:
        return score
    accuracy = parse_float(row.get("accuracy_pct"))
    if accuracy is not None:
        return accuracy
    hits = parse_float(row.get("hits"))
    shots = parse_float(row.get("shots"))
    if hits is not None and shots and shots > 0:
        return hits / shots * 100.0
    return None


def row_order(row: Dict[str, str]) -> float:
    session_order = parse_float(row.get("session_order")) or 0.0
    block_index = parse_float(row.get("block_index")) or 0.0
    return session_order * 1000.0 + block_index


def sorted_rows(rows: Iterable[Dict[str, str]]) -> List[Dict[str, str]]:
    return sorted(rows, key=lambda row: (row.get("date", ""), row_order(row), row.get("added_at", "")))


def clean_numbers(values: Iterable[Optional[float]]) -> List[float]:
    return [value for value in values if value is not None and math.isfinite(value)]


def safe_mean(values: Iterable[Optional[float]]) -> Optional[float]:
    numbers = clean_numbers(values)
    if not numbers:
        return None
    return mean(numbers)


def standard_deviation(values: Sequence[float]) -> float:
    numbers = clean_numbers(values)
    if len(numbers) < 2:
        return 0.0
    avg = mean(numbers)
    variance = sum((value - avg) ** 2 for value in numbers) / (len(numbers) - 1)
    return math.sqrt(variance)


def regression(points: Sequence[Tuple[float, Optional[float]]]) -> Optional[Dict[str, float]]:
    clean = [(x, y) for x, y in points if y is not None and math.isfinite(x) and math.isfinite(y)]
    if len(clean) < 2:
        return None
    x_mean = mean(x for x, _ in clean)
    y_mean = mean(y for _, y in clean)
    denominator = sum((x - x_mean) ** 2 for x, _ in clean)
    if denominator == 0:
        return None
    numerator = sum((x - x_mean) * (y - y_mean) for x, y in clean)
    slope = numerator / denominator
    intercept = y_mean - slope * x_mean
    ss_total = sum((y - y_mean) ** 2 for _, y in clean)
    ss_residual = sum((y - (intercept + slope * x)) ** 2 for x, y in clean)
    r2 = 1.0 if ss_total == 0 else 1.0 - ss_residual / ss_total
    return {"slope": slope, "intercept": intercept, "r2": r2}


def coefficient_of_variation(values: Iterable[Optional[float]]) -> Optional[float]:
    numbers = clean_numbers(values)
    if not numbers:
        return None
    avg = mean(numbers)
    if avg == 0:
        return None
    return standard_deviation(numbers) / abs(avg) * 100.0


def compute_variability(rows: Sequence[Dict[str, str]]) -> Dict[str, Optional[float]]:
    practice_rows = [
        row for row in rows
        if row.get("practice_condition") not in {"baseline", "retention"} and score_value(row) is not None
    ]
    if not practice_rows:
        return {"index": None, "score_cv_pct": None}
    categories = Counter(
        f"{row.get('practice_condition', '')}:{(row.get('task_variant') or 'unspecified').strip().lower()}"
        for row in practice_rows
    )
    entropy = 0.0
    for count in categories.values():
        p = count / len(practice_rows)
        entropy -= p * math.log(p)
    variability_index = entropy / math.log(len(categories)) * 100.0 if len(categories) > 1 else 0.0
    return {
        "index": variability_index,
        "score_cv_pct": coefficient_of_variation(score_value(row) for row in practice_rows),
    }


def compute_fatigue_drift(rows: Sequence[Dict[str, str]]) -> Dict[str, Optional[float]]:
    fatigue_rows = []
    for row in rows:
        pre = parse_float(row.get("fatigue_pre"))
        post = parse_float(row.get("fatigue_post"))
        if row.get("practice_condition") == "fatigue" or row.get("stage") == "fatigue" or (
            pre is not None and post is not None and post > pre
        ):
            fatigue_rows.append(row)

    if len(fatigue_rows) >= 2:
        fit = regression([
            (parse_float(row.get("block_index")) or index + 1, score_value(row))
            for index, row in enumerate(fatigue_rows)
        ])
        return {"slope": fit["slope"] if fit else None, "mode": "block"}

    rated_rows = [row for row in rows if parse_float(row.get("fatigue_post")) is not None]
    if len(rated_rows) >= 2:
        fit = regression([(parse_float(row.get("fatigue_post")) or 0.0, score_value(row)) for row in rated_rows])
        return {"slope": fit["slope"] if fit else None, "mode": "rating"}

    return {"slope": None, "mode": "none"}


def detect_plateau(acquisition_rows: Sequence[Dict[str, str]]) -> Dict[str, object]:
    if len(acquisition_rows) < 5:
        return {"status": "need_data", "detail": "Needs at least five acquisition blocks."}
    recent = acquisition_rows[-5:]
    recent_scores = [score_value(row) for row in recent]
    fit = regression([(index + 1, score) for index, score in enumerate(recent_scores)])
    if not fit:
        return {"status": "need_data", "detail": "Recent acquisition scores are not usable."}
    recent_numbers = clean_numbers(recent_scores)
    recent_mean = mean(recent_numbers)
    threshold = max(0.1, abs(recent_mean) * 0.005, standard_deviation(recent_numbers) * 0.12)
    previous = [score_value(row) for row in acquisition_rows[max(0, len(acquisition_rows) - 10): len(acquisition_rows) - 5]]
    previous_mean = safe_mean(previous)
    mean_gain = None if previous_mean is None else recent_mean - previous_mean
    plateau = abs(fit["slope"]) <= threshold and (mean_gain is None or abs(mean_gain) <= threshold * 2)
    return {
        "status": "likely" if plateau else "not_yet",
        "recent_slope": fit["slope"],
        "threshold": threshold,
        "mean_gain": mean_gain,
    }


def compute_compliance(rows: Sequence[Dict[str, str]], targets: Dict[str, float]) -> Dict[str, object]:
    target_total = sum(max(0.0, targets.get(condition, 0.0)) for condition in CONDITIONS)
    minutes = {condition: 0.0 for condition in CONDITIONS}
    for row in rows:
        condition = row.get("practice_condition") or "baseline"
        if condition not in minutes:
            minutes[condition] = 0.0
        minutes[condition] += parse_float(row.get("duration_min")) or 0.0
    actual_total = sum(minutes.values())
    distribution = []
    for condition in CONDITIONS:
        target_pct = max(0.0, targets.get(condition, 0.0)) / target_total * 100.0 if target_total else 0.0
        actual_pct = minutes.get(condition, 0.0) / actual_total * 100.0 if actual_total else 0.0
        distribution.append({"condition": condition, "actual_pct": actual_pct, "target_pct": target_pct})
    score = None
    if actual_total > 0 and target_total > 0:
        total_error = sum(abs(item["actual_pct"] - item["target_pct"]) for item in distribution)
        score = max(0.0, 100.0 - total_error / 2.0)
    return {"score": score, "distribution": distribution}


def compute_pressure(rows: Sequence[Dict[str, str]]) -> Dict[str, Optional[float]]:
    low = [score_value(row) for row in rows if (parse_float(row.get("pressure_level")) is not None and parse_float(row.get("pressure_level")) <= 3)]
    high = [score_value(row) for row in rows if (parse_float(row.get("pressure_level")) is not None and parse_float(row.get("pressure_level")) >= 7)]
    low_mean = safe_mean(low)
    high_mean = safe_mean(high)
    drop_pct = None
    if low_mean is not None and high_mean is not None and low_mean != 0:
        drop_pct = (low_mean - high_mean) / abs(low_mean) * 100.0
    return {"low_mean": low_mean, "high_mean": high_mean, "drop_pct": drop_pct}


def compute_warmup(rows: Sequence[Dict[str, str]]) -> Dict[str, Optional[float]]:
    by_date: Dict[str, List[Dict[str, str]]] = defaultdict(list)
    for row in rows:
        by_date[row.get("date", "")].append(row)
    effects = []
    for day_rows in by_date.values():
        ordered = sorted_rows(day_rows)
        warm_rows = [row for row in ordered if row.get("practice_condition") == "warmup" or row.get("stage") == "warmup"]
        if not warm_rows:
            continue
        first_warm_order = row_order(warm_rows[0])
        later_rows = [
            row for row in ordered
            if row.get("practice_condition") != "warmup" and row_order(row) > first_warm_order and score_value(row) is not None
        ]
        warm_mean = safe_mean(score_value(row) for row in warm_rows)
        later_mean = safe_mean(score_value(row) for row in later_rows)
        if warm_mean is not None and later_mean is not None:
            effects.append(later_mean - warm_mean)
    return {"effect": safe_mean(effects), "pairs": len(effects)}


def compute_sensitivity(rows: Sequence[Dict[str, str]]) -> Dict[str, object]:
    groups: Dict[str, List[float]] = defaultdict(list)
    for row in rows:
        sensitivity = parse_float(row.get("sensitivity_cm_360"))
        score = score_value(row)
        if sensitivity is None or score is None:
            continue
        groups[f"{sensitivity:.1f}"].append(score)
    levels = [
        {"sensitivity": sensitivity, "mean_score": mean(scores), "count": len(scores)}
        for sensitivity, scores in groups.items()
    ]
    levels.sort(key=lambda item: item["mean_score"], reverse=True)
    return {"levels": len(levels), "best": levels[0] if levels else None}


def compute_metrics(rows: Sequence[Dict[str, str]], targets: Dict[str, float]) -> Dict[str, object]:
    ordered = sorted_rows(rows)
    scored = [row for row in ordered if score_value(row) is not None]
    baseline_rows = [
        row for row in scored
        if row.get("practice_condition") == "baseline" or row.get("stage") == "baseline"
    ]
    acquisition_rows = [
        row for row in scored
        if row.get("practice_condition") in ACQUISITION_CONDITIONS
    ]
    retention_rows = [
        row for row in scored
        if row.get("practice_condition") == "retention" or row.get("stage") == "retention"
    ]
    transfer_rows = [
        row for row in scored
        if row.get("practice_condition") == "transfer" or row.get("stage") == "transfer"
    ]

    acquisition_fit = regression([(index + 1, score_value(row)) for index, row in enumerate(acquisition_rows)])
    late_acquisition_rows = acquisition_rows[-min(3, len(acquisition_rows)):] if acquisition_rows else []
    baseline_mean = safe_mean(score_value(row) for row in baseline_rows)
    late_acquisition_mean = safe_mean(score_value(row) for row in late_acquisition_rows)
    retention_mean = safe_mean(score_value(row) for row in retention_rows)
    transfer_mean = safe_mean(score_value(row) for row in transfer_rows)

    retention_loss_pct = None
    if late_acquisition_mean is not None and retention_mean is not None and late_acquisition_mean != 0:
        retention_loss_pct = (late_acquisition_mean - retention_mean) / abs(late_acquisition_mean) * 100.0

    transfer_score_pct = None
    if transfer_mean is not None and late_acquisition_mean is not None:
        if baseline_mean is not None and late_acquisition_mean != baseline_mean:
            transfer_score_pct = (transfer_mean - baseline_mean) / (late_acquisition_mean - baseline_mean) * 100.0
        elif late_acquisition_mean != 0:
            transfer_score_pct = transfer_mean / late_acquisition_mean * 100.0

    variability = compute_variability(scored)
    fatigue = compute_fatigue_drift(scored)
    pressure = compute_pressure(scored)
    warmup = compute_warmup(scored)
    sensitivity = compute_sensitivity(scored)

    return {
        "rows": len(ordered),
        "scored_rows": len(scored),
        "baseline_count": len(baseline_rows),
        "baseline_mean": baseline_mean,
        "acquisition_count": len(acquisition_rows),
        "acquisition_slope": acquisition_fit["slope"] if acquisition_fit else None,
        "acquisition_r2": acquisition_fit["r2"] if acquisition_fit else None,
        "late_acquisition_mean": late_acquisition_mean,
        "retention_count": len(retention_rows),
        "retention_mean": retention_mean,
        "retention_loss_pct": retention_loss_pct,
        "transfer_count": len(transfer_rows),
        "transfer_mean": transfer_mean,
        "transfer_score_pct": transfer_score_pct,
        "variability_index": variability["index"],
        "score_cv_pct": variability["score_cv_pct"],
        "fatigue_drift": fatigue["slope"],
        "fatigue_mode": fatigue["mode"],
        "plateau": detect_plateau(acquisition_rows),
        "practice_distribution_compliance": compute_compliance(ordered, targets),
        "pressure_drop_pct": pressure["drop_pct"],
        "low_pressure_mean": pressure["low_mean"],
        "high_pressure_mean": pressure["high_mean"],
        "warmup_effect": warmup["effect"],
        "warmup_pairs": warmup["pairs"],
        "sensitivity_best": sensitivity["best"],
        "sensitivity_levels": sensitivity["levels"],
    }


def load_csv(path: Path) -> List[Dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def fmt(value: object, digits: int = 2, suffix: str = "") -> str:
    if value is None:
        return "need data"
    if isinstance(value, (int, float)):
        return f"{value:.{digits}f}{suffix}"
    return str(value)


def print_report(metrics: Dict[str, object], path: Path) -> None:
    compliance = metrics["practice_distribution_compliance"]
    plateau = metrics["plateau"]
    best_sensitivity = metrics["sensitivity_best"]

    print(f"Learning Adaptation Lab analysis: {path}")
    print(f"Rows: {metrics['rows']} total, {metrics['scored_rows']} scored")
    print(f"Baseline mean: {fmt(metrics['baseline_mean'])} from {metrics['baseline_count']} rows")
    print(f"Acquisition slope: {fmt(metrics['acquisition_slope'])} score/block (R2 {fmt(metrics['acquisition_r2'])})")
    print(f"Retention loss: {fmt(metrics['retention_loss_pct'], 1, '%')}")
    print(f"Transfer score: {fmt(metrics['transfer_score_pct'], 1, '%')}")
    print(f"Variability index: {fmt(metrics['variability_index'], 1)} (score CV {fmt(metrics['score_cv_pct'], 1, '%')})")
    print(f"Fatigue drift: {fmt(metrics['fatigue_drift'])} via {metrics['fatigue_mode']} mode")
    print(f"Plateau: {plateau.get('status')} {plateau}")
    print(f"Practice distribution compliance: {fmt(compliance.get('score'), 1, '%')}")
    print(f"Warm-up effect: {fmt(metrics['warmup_effect'])} across {metrics['warmup_pairs']} matched day(s)")
    print(f"Pressure drop: {fmt(metrics['pressure_drop_pct'], 1, '%')}")
    if best_sensitivity:
        print(
            "Best sensitivity: "
            f"{best_sensitivity['sensitivity']} cm/360, "
            f"mean score {best_sensitivity['mean_score']:.2f}, "
            f"n={best_sensitivity['count']}"
        )
    else:
        print("Best sensitivity: need data")


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze Learning Adaptation Lab CSV exports.")
    parser.add_argument("csv_path", type=Path, help="Path to a Learning Adaptation Lab CSV export.")
    parser.add_argument("--json", action="store_true", help="Print metrics as JSON.")
    args = parser.parse_args()

    rows = load_csv(args.csv_path)
    metrics = compute_metrics(rows, DEFAULT_TARGETS)
    if args.json:
        print(json.dumps(metrics, indent=2, sort_keys=True))
    else:
        print_report(metrics, args.csv_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

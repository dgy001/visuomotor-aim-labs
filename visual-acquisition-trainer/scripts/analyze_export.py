#!/usr/bin/env python3
"""Analyze exported visual acquisition experiment JSON."""

from __future__ import annotations

import argparse
import json
import math
import statistics
from collections import defaultdict
from pathlib import Path


MODULES = {
    "search": "快速视觉搜索",
    "peripheral": "外周侦测",
    "flash": "短时闪现定位",
    "tracking": "多目标追踪",
    "prediction": "运动预测",
    "gng": "Go / No-Go",
}


def median(values: list[float | int | None]) -> float | None:
    clean = [float(value) for value in values if isinstance(value, (int, float)) and math.isfinite(value)]
    if not clean:
        return None
    return statistics.median(clean)


def summarize(records: list[dict]) -> dict:
    total = len(records)
    correct = sum(1 for record in records if record.get("correct"))
    return {
        "trials": total,
        "accuracy": correct / total if total else 0.0,
        "medianRt": median([record.get("rt") for record in records]),
        "medianError": median([record.get("error") for record in records]),
        "falseAlarmRate": sum(record.get("falseAlarm") or 0 for record in records) / total if total else 0.0,
        "missRate": sum(record.get("miss") or 0 for record in records) / total if total else 0.0,
    }


def normal_inv(p: float) -> float:
    # Acklam approximation, matching the browser app.
    a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
    plow = 0.02425
    phigh = 1 - plow
    if p <= 0 or p >= 1:
        return 0.0
    if p < plow:
        q = math.sqrt(-2 * math.log(p))
        numerator = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5])
        denominator = ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
        return numerator / denominator
    if p > phigh:
        q = math.sqrt(-2 * math.log(1 - p))
        numerator = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5])
        denominator = ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
        return -numerator / denominator
    q = p - 0.5
    r = q * q
    numerator = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q
    denominator = (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    return numerator / denominator


def signal_metrics(records: list[dict]) -> dict | None:
    go = [record for record in records if record.get("signal") == "go"]
    nogo = [record for record in records if record.get("signal") == "nogo"]
    if len(go) < 8 or len(nogo) < 8:
        return None
    hits = sum(1 for record in go if record.get("correct"))
    false_alarms = sum(1 for record in nogo if (record.get("falseAlarm") or 0) > 0)
    hit_rate = (hits + 0.5) / (len(go) + 1)
    false_alarm_rate = (false_alarms + 0.5) / (len(nogo) + 1)
    hit_z = normal_inv(hit_rate)
    false_alarm_z = normal_inv(false_alarm_rate)
    return {
        "dprime": hit_z - false_alarm_z,
        "criterion": -0.5 * (hit_z + false_alarm_z),
        "hitRate": hit_rate,
        "falseAlarmRate": false_alarm_rate,
    }


def search_slope(records: list[dict]) -> float | None:
    points = []
    for record in records:
        params = record.get("params") or {}
        distractors = params.get("distractors")
        rt = record.get("rt")
        if isinstance(distractors, (int, float)) and isinstance(rt, (int, float)):
            points.append((float(distractors), float(rt)))
    if len(points) < 12 or len({point[0] for point in points}) < 2:
        return None
    mean_x = statistics.mean(point[0] for point in points)
    mean_y = statistics.mean(point[1] for point in points)
    numerator = sum((x - mean_x) * (y - mean_y) for x, y in points)
    denominator = sum((x - mean_x) ** 2 for x, _y in points)
    return numerator / denominator if denominator else None


def pct_change(old: float | None, new: float | None, lower_is_better: bool = True) -> float | None:
    if old is None or new is None or old == 0:
        return None
    if lower_is_better:
        return (old - new) / old
    return (new - old) / old


def latest_assessments(assessments: list[dict]) -> dict[str, dict]:
    latest = {}
    for assessment in sorted(assessments, key=lambda item: item.get("at", 0), reverse=True):
        module_id = assessment.get("moduleId")
        if module_id and assessment.get("type") != "baseline" and module_id not in latest:
            latest[module_id] = assessment
    return latest


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze visual acquisition experiment export JSON.")
    parser.add_argument("export_json", type=Path)
    args = parser.parse_args()

    data = json.loads(args.export_json.read_text(encoding="utf-8"))
    records = data.get("records", [])
    baselines = data.get("baselines", {})
    assessments = data.get("assessments", [])
    latest = latest_assessments(assessments)

    by_module = defaultdict(list)
    for record in records:
        by_module[record.get("moduleId")].append(record)

    print(f"Protocol: {data.get('protocolVersion', 'unknown')}")
    print(f"Athlete: {(data.get('experiment') or {}).get('athleteId', 'unknown')}")
    print(f"Trials: {len(records)}")
    print()

    improved_count = 0
    for module_id, name in MODULES.items():
        baseline = baselines.get(module_id)
        current = latest.get(module_id) or summarize(by_module.get(module_id, [])[:120])
        if not baseline:
            print(f"{name}: missing baseline")
            continue

        rt_gain = pct_change(baseline.get("medianRt"), current.get("medianRt"))
        error_gain = pct_change(baseline.get("medianError"), current.get("medianError"))
        acc_delta = current.get("accuracy", 0) - baseline.get("accuracy", 0)
        improved = acc_delta >= -0.03 and (
            (rt_gain is not None and rt_gain >= 0.08)
            or (error_gain is not None and error_gain >= 0.10)
            or acc_delta >= 0.08
        )
        improved_count += int(improved)
        print(f"{name}: {'IMPROVED' if improved else 'not yet'}")
        print(f"  accuracy: {baseline.get('accuracy', 0):.2%} -> {current.get('accuracy', 0):.2%}")
        print(f"  median RT: {baseline.get('medianRt')} -> {current.get('medianRt')} ({fmt_pct(rt_gain)})")
        print(f"  median error: {baseline.get('medianError')} -> {current.get('medianError')} ({fmt_pct(error_gain)})")

    print()
    print(f"Improved modules: {improved_count}/6")
    slope = search_slope(by_module.get("search", []))
    if slope is not None:
        print(f"Search slope: {slope:.2f} ms/distractor")
    signal = signal_metrics(by_module.get("gng", []))
    if signal:
        print(f"d': {signal['dprime']:.2f}; criterion: {signal['criterion']:.2f}")

    if improved_count >= 4:
        print("Decision: practical improvement criterion met.")
    else:
        print("Decision: continue protocol or collect post-test data.")
    return 0


def fmt_pct(value: float | None) -> str:
    return "--" if value is None else f"{value:.1%}"


if __name__ == "__main__":
    raise SystemExit(main())

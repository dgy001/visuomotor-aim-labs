#!/usr/bin/env python3
"""Analyze exported visuomotor mapping experiment data."""

from __future__ import annotations

import argparse
import csv
import json
import math
import statistics
from collections import defaultdict
from pathlib import Path
from typing import Any


MODULES = ["ballistic", "adaptation", "correction", "micro", "transfer"]
PHASES = ["baseline", "mid", "post", "retention"]
PHASE_LABELS = {
    "baseline": "baseline",
    "mid": "mid",
    "post": "post",
    "retention": "retention",
}


def parse_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "yes", "y"}


def parse_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def median(values: list[float | None]) -> float:
    clean = [value for value in values if value is not None and math.isfinite(value)]
    return statistics.median(clean) if clean else math.nan


def mean(values: list[float | None]) -> float:
    clean = [value for value in values if value is not None and math.isfinite(value)]
    return sum(clean) / len(clean) if clean else math.nan


def pct(value: float) -> str:
    return "--" if math.isnan(value) else f"{value * 100:.1f}%"


def signed_pct(value: float) -> str:
    if math.isnan(value):
        return "--"
    sign = "+" if value > 0 else ""
    return f"{sign}{value * 100:.1f}%"


def num(value: float, digits: int = 3) -> str:
    return "--" if math.isnan(value) else f"{value:.{digits}f}"


def ms(value: float) -> str:
    return "--" if math.isnan(value) else f"{value:.0f}ms"


def px(value: float) -> str:
    return "--" if math.isnan(value) else f"{value:.1f}px"


def deg(value: float) -> str:
    return "--" if math.isnan(value) else f"{value:.1f}deg"


def load_records(paths: list[Path]) -> list[dict[str, Any]]:
    records: dict[str, dict[str, Any]] = {}
    for path in paths:
        for record in load_one(path):
            record_id = str(record.get("id") or f"{path}:{len(records)}")
            records[record_id] = normalize_record(record)
    return sorted(records.values(), key=lambda row: str(row.get("at", "")))


def load_one(path: Path) -> list[dict[str, Any]]:
    suffix = path.suffix.lower()
    if suffix == ".json":
        with path.open(encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and isinstance(data.get("records"), list):
            return data["records"]
        if isinstance(data, list):
            return data
        raise ValueError(f"{path} does not contain records")

    if suffix == ".csv":
        with path.open(newline="", encoding="utf-8-sig") as fh:
            return list(csv.DictReader(fh))

    raise ValueError(f"unsupported file type: {path}")


def normalize_record(record: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(record)
    normalized["success"] = parse_bool(record.get("success"))
    normalized["missed"] = parse_bool(record.get("missed"))
    normalized["mode"] = record.get("mode") or ""
    normalized["module"] = record.get("module") or ""
    normalized["experimentPhase"] = record.get("experimentPhase") or "unknown"
    for key in [
        "level",
        "responseTime",
        "movementTime",
        "endpointError",
        "normalizedError",
        "initialAngleError",
        "corrections",
        "correctionLatency",
        "jitter",
        "pathEfficiency",
        "idIndex",
        "throughput",
        "targetRadius",
        "distance",
        "rotation",
        "gain",
        "feedbackDelay",
    ]:
        normalized[key] = parse_float(record.get(key))
    return normalized


def fixed_test_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [record for record in records if record.get("mode") == "test"]


def module_summary(records: list[dict[str, Any]]) -> dict[str, float]:
    count = len(records)
    hit_rate = sum(1 for record in records if record["success"]) / count if count else math.nan
    throughput = median([record.get("throughput") for record in records if (record.get("throughput") or 0) < 30])
    normalized_error = median([record.get("normalizedError") for record in records])
    path_efficiency = median([record.get("pathEfficiency") for record in records])
    score = module_score(hit_rate, throughput, normalized_error, path_efficiency, records)
    return {
        "count": count,
        "hit_rate": hit_rate,
        "movement_time": median([record.get("movementTime") for record in records]),
        "throughput": throughput,
        "endpoint_error": median([record.get("endpointError") for record in records]),
        "normalized_error": normalized_error,
        "initial_angle": median([record.get("initialAngleError") for record in records]),
        "correction_latency": median([record.get("correctionLatency") for record in records]),
        "jitter": median([record.get("jitter") for record in records]),
        "path_efficiency": path_efficiency,
        "score": score,
    }


def module_score(
    hit_rate: float, throughput: float, normalized_error: float, path_efficiency: float, records: list[dict[str, Any]]
) -> float:
    if math.isnan(hit_rate) or math.isnan(throughput):
        return math.nan
    error_penalty = 1 + (normalized_error if not math.isnan(normalized_error) else 1.0)
    path_multiplier = 0.75 + 0.25 * (path_efficiency if not math.isnan(path_efficiency) else 0.75)
    score = hit_rate * throughput * path_multiplier / error_penalty

    module = records[0].get("module") if records else ""
    if module == "correction":
        correction = median([record.get("correctionLatency") for record in records])
        if not math.isnan(correction):
            score *= 1 / (1 + correction / 1000)
    if module == "micro":
        jitter = median([record.get("jitter") for record in records])
        if not math.isnan(jitter):
            score *= 1 / (1 + jitter / 20)
    return score


def phase_summary(records: list[dict[str, Any]], phase: str) -> dict[str, Any] | None:
    selected = [record for record in records if record.get("experimentPhase") == phase]
    if not selected:
        return None
    modules = {}
    for module in MODULES:
        rows = [record for record in selected if record.get("module") == module]
        modules[module] = module_summary(rows)
    module_scores = [summary["score"] for summary in modules.values()]
    return {
        "phase": phase,
        "trials": len(selected),
        "modules": modules,
        "composite": mean(module_scores),
        "hit_rate": mean([summary["hit_rate"] for summary in modules.values()]),
        "throughput": mean([summary["throughput"] for summary in modules.values()]),
        "normalized_error": mean([summary["normalized_error"] for summary in modules.values()]),
        "initial_angle": mean([summary["initial_angle"] for summary in modules.values()]),
        "path_efficiency": mean([summary["path_efficiency"] for summary in modules.values()]),
    }


def relative_change(after: float, before: float, lower_is_better: bool = False) -> float:
    if math.isnan(after) or math.isnan(before) or before == 0:
        return math.nan
    raw = (after - before) / before
    return -raw if lower_is_better else raw


def print_phase(summary: dict[str, Any] | None) -> None:
    if not summary:
        return
    print(f"\n{PHASE_LABELS.get(summary['phase'], summary['phase'])}:")
    print(f"  trials: {summary['trials']}")
    print(f"  composite: {num(summary['composite'])}")
    print(f"  hit_rate: {pct(summary['hit_rate'])}")
    print(f"  throughput: {num(summary['throughput'])} b/s")
    print(f"  normalized_error: {num(summary['normalized_error'])}")
    print(f"  initial_angle: {deg(summary['initial_angle'])}")
    print("  modules:")
    for module, row in summary["modules"].items():
        print(
            "    "
            f"{module:10s} n={row['count']:3.0f} "
            f"score={num(row['score'])} "
            f"hit={pct(row['hit_rate'])} "
            f"tp={num(row['throughput'], 2)} "
            f"npe={num(row['normalized_error'], 2)} "
            f"init={deg(row['initial_angle'])} "
            f"corr={ms(row['correction_latency'])} "
            f"jit={px(row['jitter'])}"
        )


def bottleneck_report(baseline: dict[str, Any], post: dict[str, Any]) -> list[tuple[str, float]]:
    rows = []
    for module in MODULES:
        base_score = baseline["modules"][module]["score"]
        post_score = post["modules"][module]["score"]
        rows.append((module, relative_change(post_score, base_score)))
    return sorted(rows, key=lambda item: -999 if math.isnan(item[1]) else item[1])


def conclude(summaries: dict[str, dict[str, Any] | None]) -> None:
    baseline = summaries.get("baseline")
    post = summaries.get("post")
    retention = summaries.get("retention")
    if not baseline or not post:
        print("\nConclusion: NEED BASELINE AND POST")
        print("Run fixed tests in the baseline phase and post phase, then export again.")
        return

    composite_delta = relative_change(post["composite"], baseline["composite"])
    hit_delta = post["hit_rate"] - baseline["hit_rate"]
    npe_delta = relative_change(post["normalized_error"], baseline["normalized_error"], lower_is_better=True)
    throughput_delta = relative_change(post["throughput"], baseline["throughput"])
    initial_delta = relative_change(post["initial_angle"], baseline["initial_angle"], lower_is_better=True)

    print("\npre-post change:")
    print(f"  composite: {signed_pct(composite_delta)}")
    print(f"  hit_rate: {signed_pct(hit_delta)}")
    print(f"  throughput: {signed_pct(throughput_delta)}")
    print(f"  normalized_error improvement: {signed_pct(npe_delta)}")
    print(f"  initial_angle improvement: {signed_pct(initial_delta)}")

    retained_ok = True
    if retention:
        retained = retention["composite"] - baseline["composite"]
        gained = post["composite"] - baseline["composite"]
        retention_ratio = retained / gained if gained > 0 else math.nan
        retained_ok = not math.isnan(retention_ratio) and retention_ratio >= 0.5
        print(f"  retention_ratio: {pct(retention_ratio)}")
    else:
        print("  retention_ratio: pending")

    score_ok = composite_delta >= 0.08
    hit_ok = hit_delta >= -0.03
    precision_or_speed_ok = npe_delta >= 0.10 or throughput_delta >= 0.08
    initial_ok = initial_delta >= 0 or (throughput_delta >= 0.08 and hit_ok)
    success = score_ok and hit_ok and precision_or_speed_ok and initial_ok and retained_ok

    print("\ncriteria:")
    print(f"  composite +8%: {'PASS' if score_ok else 'NO'}")
    print(f"  hit rate drop <= 3pp: {'PASS' if hit_ok else 'NO'}")
    print(f"  precision or throughput improved: {'PASS' if precision_or_speed_ok else 'NO'}")
    print(f"  initial movement not worse: {'PASS' if initial_ok else 'NO'}")
    print(f"  retention >= 50% of gain: {'PASS' if retained_ok else 'PENDING/NO'}")

    print("\nmodule bottlenecks:")
    for module, delta in bottleneck_report(baseline, post):
        print(f"  {module:10s} {signed_pct(delta)}")

    print("\nConclusion:", "PASS" if success else "NOT YET")


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze visuomotor mapping experiment exports.")
    parser.add_argument("files", nargs="+", type=Path, help="Exported JSON or CSV files")
    args = parser.parse_args()

    records = load_records(args.files)
    tests = fixed_test_records(records)
    print(f"loaded_records: {len(records)}")
    print(f"fixed_test_records: {len(tests)}")

    summaries = {phase: phase_summary(tests, phase) for phase in PHASES}
    for phase in PHASES:
        print_phase(summaries[phase])
    conclude(summaries)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

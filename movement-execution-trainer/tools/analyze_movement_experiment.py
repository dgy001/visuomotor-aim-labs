#!/usr/bin/env python3
from __future__ import annotations

import argparse
import csv
import datetime as dt
import math
from collections import defaultdict
from pathlib import Path
from statistics import median


MODULES = {
    "flick": "Flick",
    "micro": "Micro-adjust",
    "tracking": "Tracking",
    "switch": "Target switching",
    "transfer": "Transfer analog",
    "fitts": "Fitts law",
}

PRIMARY = {
    "flick": ("median_throughput", "higher", "throughput"),
    "micro": ("median_norm_error", "lower", "normalized endpoint error"),
    "tracking": ("median_tracking_rms", "lower", "tracking RMS"),
    "switch": ("median_switch_latency", "lower", "switch latency"),
    "transfer": ("median_transfer_error", "lower", "transfer error"),
    "fitts": ("median_throughput", "higher", "throughput"),
}


def fnum(value):
    if value in (None, ""):
        return None
    try:
        out = float(value)
    except ValueError:
        return None
    return out if math.isfinite(out) else None


def fbool(value):
    return str(value).lower() in {"true", "1", "yes"}


def ftime(value):
    if not value:
        return None
    try:
        return dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def finite(values):
    return [value for value in values if value is not None and math.isfinite(value)]


def med(values):
    clean = finite(values)
    return median(clean) if clean else None


def avg(values):
    clean = finite(values)
    return sum(clean) / len(clean) if clean else None


def load_rows(path: Path):
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
      reader = csv.DictReader(handle)
      rows = []
      for row in reader:
          module = row.get("moduleId", "")
          if module not in MODULES:
              continue
          rows.append(
              {
                  "at": ftime(row.get("at")),
                  "session": row.get("sessionId") or "",
                  "module": module,
                  "mode": row.get("mode") or "",
                  "correct": fbool(row.get("correct")),
                  "throughput": fnum(row.get("throughput")),
                  "id": fnum(row.get("indexDifficulty")),
                  "movement_time": fnum(row.get("movementTime")),
                  "endpoint": fnum(row.get("endpointError")),
                  "norm_error": fnum(row.get("normalizedEndpointError")),
                  "corrections": fnum(row.get("correctionCount")),
                  "tracking_rms": fnum(row.get("trackingRms")),
                  "switch_latency": fnum(row.get("switchLatency")),
                  "transfer_error": fnum(row.get("transferError")),
                  "accuracy": fnum(row.get("accuracy")),
                  "score": fnum(row.get("score")),
              }
          )
    return sorted(rows, key=lambda item: item["at"] or dt.datetime.min.replace(tzinfo=dt.timezone.utc))


def summarize(rows):
    total = len(rows)
    return {
        "n": total,
        "accuracy": avg([row["accuracy"] for row in rows]),
        "median_throughput": med([row["throughput"] for row in rows]),
        "median_id": med([row["id"] for row in rows]),
        "median_movement_time": med([row["movement_time"] for row in rows]),
        "median_endpoint": med([row["endpoint"] for row in rows]),
        "median_norm_error": med([row["norm_error"] for row in rows]),
        "median_corrections": med([row["corrections"] for row in rows]),
        "median_tracking_rms": med([row["tracking_rms"] for row in rows]),
        "median_switch_latency": med([row["switch_latency"] for row in rows]),
        "median_transfer_error": med([row["transfer_error"] for row in rows]),
    }


def fixed_sessions(rows):
    grouped = defaultdict(lambda: defaultdict(list))
    for row in rows:
        if row["mode"] != "test":
            continue
        sid = row["session"] or f"{row['module']}:{row['at'].date() if row['at'] else 'unknown'}"
        grouped[row["module"]][sid].append(row)
    return {
        module: sorted(blocks.values(), key=lambda block: block[0]["at"] or dt.datetime.min.replace(tzinfo=dt.timezone.utc))
        for module, blocks in grouped.items()
    }


def blocks_for(rows, module, block_size):
    sessions = [block for block in fixed_sessions(rows).get(module, []) if len(block) >= max(10, block_size // 2)]
    if len(sessions) >= 2:
        return sessions[0], sessions[-1], "fixed-test"
    module_rows = [row for row in rows if row["module"] == module]
    if len(module_rows) >= block_size * 2:
        return module_rows[:block_size], module_rows[-block_size:], "training-proxy"
    if len(module_rows) >= 12:
        half = len(module_rows) // 2
        return module_rows[:half], module_rows[half:], "low-sample-proxy"
    return [], [], "insufficient"


def improvement(pre, post, direction):
    if pre is None or post is None or pre == 0:
        return None
    return (pre - post) / abs(pre) if direction == "lower" else (post - pre) / abs(pre)


def fmt(value, kind="num"):
    if value is None or not math.isfinite(value):
        return "--"
    if kind == "pct":
        return f"{value * 100:.1f}%"
    if kind == "ms":
        return f"{value:.0f}ms"
    if kind == "px":
        return f"{value:.0f}px"
    return f"{value:.2f}"


def analyze(rows, block_size):
    report = {}
    for module in MODULES:
        pre_rows, post_rows, evidence = blocks_for(rows, module, block_size)
        pre = summarize(pre_rows)
        post = summarize(post_rows)
        key, direction, label = PRIMARY[module]
        change = improvement(pre.get(key), post.get(key), direction)
        if change is None:
            status = "insufficient"
        elif change >= 0.15:
            status = "primary improvement"
        elif change >= 0.05:
            status = "small improvement"
        elif change <= -0.10:
            status = "regression"
        else:
            status = "unclear"
        report[module] = {
            "evidence": evidence,
            "pre": pre,
            "post": post,
            "metric": key,
            "label": label,
            "change": change,
            "status": status,
        }
    return report


def render(rows, report):
    lines = [
        "# Movement Execution Experiment Report",
        "",
        f"- Total rows: {len(rows)}",
        f"- Start: {rows[0]['at'].isoformat() if rows else '--'}",
        f"- End: {rows[-1]['at'].isoformat() if rows else '--'}",
        "",
        "| Module | Evidence | Primary metric | Pre | Post | Change | Status |",
        "|---|---:|---|---:|---:|---:|---|",
    ]
    passed = 0
    valid = 0
    for module, name in MODULES.items():
        item = report[module]
        key = item["metric"]
        kind = "num"
        if "latency" in key or "time" in key:
            kind = "ms"
        elif "rms" in key or "error" in key:
            kind = "px" if key != "median_norm_error" else "num"
        pre = item["pre"].get(key)
        post = item["post"].get(key)
        change = item["change"]
        if change is not None:
            valid += 1
            if change >= 0.15:
                passed += 1
        lines.append(f"| {name} | {item['evidence']} | {item['label']} | {fmt(pre, kind)} | {fmt(post, kind)} | {fmt(change, 'pct')} | {item['status']} |")
    lines.extend(["", "## Verdict", ""])
    if valid == 0:
        lines.append("Insufficient data. Complete fixed-test baseline and post-test.")
    elif passed >= 3:
        lines.append(f"{passed}/{valid} primary metrics improved by >=15%. This supports real movement-execution improvement if no control variables were violated.")
    else:
        lines.append(f"{passed}/{valid} primary metrics improved by >=15%. Current evidence is not strong enough.")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("csv_path", type=Path)
    parser.add_argument("--block-size", type=int, default=24)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    rows = load_rows(args.csv_path)
    report = analyze(rows, args.block_size)
    markdown = render(rows, report)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(markdown, encoding="utf-8")
    print(markdown)


if __name__ == "__main__":
    main()

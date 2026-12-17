#!/usr/bin/env python3
"""
Analyze exported CSV from the generic prediction model trainer.

This script intentionally uses only the Python standard library so the project
can run on a clean macOS install.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import math
from collections import defaultdict
from pathlib import Path
from statistics import median


MODULES = {
    "extrapolate": "空间外推",
    "intercept": "时间截获",
    "change": "变向更新",
    "pattern": "模型选择",
    "calibration": "置信校准",
}

PRIMARY_METRICS = {
    "extrapolate": ("median_npe", "lower", "NPE"),
    "intercept": ("median_abs_timing", "lower", "绝对时间误差"),
    "change": ("median_update_gain", "higher", "更新收益"),
    "pattern": ("accuracy", "higher", "模型选择正确率"),
    "calibration": ("mean_brier", "lower", "Brier"),
}


def parse_float(value: str | None) -> float | None:
    if value is None or value == "":
        return None
    try:
        parsed = float(value)
    except ValueError:
        return None
    return parsed if math.isfinite(parsed) else None


def parse_bool(value: str | None) -> bool:
    return str(value).strip().lower() in {"true", "1", "yes", "y"}


def parse_time(value: str | None) -> dt.datetime | None:
    if not value:
        return None
    clean = value.replace("Z", "+00:00")
    try:
        return dt.datetime.fromisoformat(clean)
    except ValueError:
        return None


def clean_rows(path: Path) -> list[dict]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))

    cleaned = []
    for row in rows:
        module = row.get("moduleId", "")
        if module not in MODULES:
            continue
        cleaned.append(
            {
                "at": parse_time(row.get("at")),
                "session_id": row.get("sessionId") or "",
                "module": module,
                "mode": row.get("mode") or "",
                "correct": parse_bool(row.get("correct")),
                "rt": parse_float(row.get("rt")),
                "spatial_error": parse_float(row.get("spatialError")),
                "npe": parse_float(row.get("normalizedError")),
                "abs_timing": parse_float(row.get("temporalError")),
                "signed_timing": parse_float(row.get("signedTemporalError")),
                "update_gain": parse_float(row.get("updateGain")),
                "confidence": parse_float(row.get("confidence")),
                "brier": parse_float(row.get("brier")),
                "score": parse_float(row.get("score")),
                "difficulty": parse_float(row.get("difficulty")),
            }
        )
    return sorted(cleaned, key=lambda item: item["at"] or dt.datetime.min.replace(tzinfo=dt.timezone.utc))


def finite(values):
    return [value for value in values if value is not None and math.isfinite(value)]


def safe_median(values) -> float | None:
    data = finite(values)
    return median(data) if data else None


def safe_mean(values) -> float | None:
    data = finite(values)
    return sum(data) / len(data) if data else None


def summarize(rows: list[dict]) -> dict:
    total = len(rows)
    correct = sum(1 for row in rows if row["correct"])
    return {
        "n": total,
        "accuracy": correct / total if total else None,
        "median_rt": safe_median([row["rt"] for row in rows]),
        "median_npe": safe_median([row["npe"] for row in rows]),
        "median_spatial_error": safe_median([row["spatial_error"] for row in rows]),
        "median_abs_timing": safe_median([row["abs_timing"] for row in rows]),
        "mean_signed_timing": safe_mean([row["signed_timing"] for row in rows]),
        "median_update_gain": safe_median([row["update_gain"] for row in rows]),
        "mean_brier": safe_mean([row["brier"] for row in rows]),
        "median_score": safe_median([row["score"] for row in rows]),
        "median_difficulty": safe_median([row["difficulty"] for row in rows]),
    }


def group_fixed_tests(rows: list[dict]) -> dict[str, list[list[dict]]]:
    tests = defaultdict(lambda: defaultdict(list))
    for row in rows:
        if row["mode"] != "test":
            continue
        session_id = row["session_id"] or f"{row['module']}:{row['at'].date() if row['at'] else 'unknown'}"
        tests[row["module"]][session_id].append(row)

    grouped = {}
    for module, sessions in tests.items():
        ordered = sorted(
            sessions.values(),
            key=lambda session_rows: session_rows[0]["at"] or dt.datetime.min.replace(tzinfo=dt.timezone.utc),
        )
        grouped[module] = ordered
    return grouped


def first_last_blocks(rows: list[dict], module: str, block_size: int) -> tuple[list[dict], list[dict], str]:
    tests = group_fixed_tests(rows).get(module, [])
    complete_tests = [block for block in tests if len(block) >= max(10, block_size // 2)]
    if len(complete_tests) >= 2:
        return complete_tests[0], complete_tests[-1], "fixed-test"

    module_rows = [row for row in rows if row["module"] == module]
    if len(module_rows) >= block_size * 2:
        return module_rows[:block_size], module_rows[-block_size:], "training-proxy"
    if len(module_rows) >= 12:
        half = len(module_rows) // 2
        return module_rows[:half], module_rows[half:], "low-sample-proxy"
    return [], [], "insufficient"


def improvement(pre: float | None, post: float | None, direction: str) -> float | None:
    if pre is None or post is None or pre == 0:
        return None
    if direction == "lower":
        return (pre - post) / abs(pre)
    return (post - pre) / abs(pre)


def fmt(value: float | None, kind: str = "number") -> str:
    if value is None or not math.isfinite(value):
        return "--"
    if kind == "pct":
        return f"{value * 100:.1f}%"
    if kind == "ms":
        return f"{value:.0f}ms"
    if kind == "px":
        return f"{value:.0f}px"
    return f"{value:.3f}" if abs(value) < 10 else f"{value:.1f}"


def verdict(module: str, pre: dict, post: dict) -> tuple[str, float | None]:
    metric_key, direction, _label = PRIMARY_METRICS[module]
    change = improvement(pre.get(metric_key), post.get(metric_key), direction)
    if change is None:
        return "证据不足", None
    if change >= 0.15:
        return "达成主要提升", change
    if change >= 0.05:
        return "轻微提升", change
    if change <= -0.10:
        return "退步", change
    return "未见明确提升", change


def analyze(rows: list[dict], block_size: int) -> dict:
    module_reports = {}
    for module in MODULES:
        pre_rows, post_rows, evidence = first_last_blocks(rows, module, block_size)
        pre = summarize(pre_rows)
        post = summarize(post_rows)
        status, change = verdict(module, pre, post)
        module_reports[module] = {
            "evidence": evidence,
            "pre": pre,
            "post": post,
            "status": status,
            "primary_change": change,
        }
    return {
        "rows": len(rows),
        "start": rows[0]["at"] if rows else None,
        "end": rows[-1]["at"] if rows else None,
        "modules": module_reports,
    }


def render_markdown(report: dict) -> str:
    lines = [
        "# 预测模型专项实验报告",
        "",
        f"- 总记录数：{report['rows']}",
        f"- 数据开始：{report['start'].isoformat() if report['start'] else '--'}",
        f"- 数据结束：{report['end'].isoformat() if report['end'] else '--'}",
        "",
        "## 主要结论",
        "",
    ]

    passed = 0
    valid = 0
    for module, item in report["modules"].items():
        if item["primary_change"] is not None:
            valid += 1
        if item["primary_change"] is not None and item["primary_change"] >= 0.15:
            passed += 1

    if valid == 0:
        lines.append("当前数据不足，不能判断能力是否提升。先完成固定测试基线和至少 2 周训练。")
    elif passed >= 3:
        lines.append(f"主要指标中 {passed}/{valid} 个达到 >=15% 提升，支持专项能力发生真实提高。")
    else:
        lines.append(f"主要指标中 {passed}/{valid} 个达到 >=15% 提升，暂不能判定专项能力稳定提高。")

    lines.extend(
        [
            "",
            "## 模块明细",
            "",
            "| 模块 | 证据等级 | 主指标 | 前测 | 后测 | 变化 | 判定 |",
            "|---|---:|---|---:|---:|---:|---|",
        ]
    )

    for module, name in MODULES.items():
        item = report["modules"][module]
        metric_key, direction, label = PRIMARY_METRICS[module]
        pre_value = item["pre"].get(metric_key)
        post_value = item["post"].get(metric_key)
        change = item["primary_change"]
        metric_kind = "pct" if metric_key in {"accuracy", "median_update_gain"} else "number"
        if metric_key == "median_abs_timing":
            metric_kind = "ms"
        lines.append(
            "| "
            + " | ".join(
                [
                    name,
                    item["evidence"],
                    label,
                    fmt(pre_value, metric_kind),
                    fmt(post_value, metric_kind),
                    fmt(change, "pct"),
                    item["status"],
                ]
            )
            + " |"
        )

    lines.extend(["", "## 质量控制", ""])
    for module, name in MODULES.items():
        item = report["modules"][module]
        pre_n = item["pre"]["n"]
        post_n = item["post"]["n"]
        warning = ""
        if item["evidence"] != "fixed-test":
            warning = "，不是严格固定测试证据"
        if min(pre_n, post_n) < 20:
            warning += "，样本偏少"
        lines.append(f"- {name}：前测 n={pre_n}，后测 n={post_n}{warning}。")

    lines.extend(
        [
            "",
            "## 判定规则",
            "",
            "- 强证据：至少 3 个主指标在固定测试中提升 >=15%，且没有任一主指标退步 >=10%。",
            "- 中等证据：训练代理数据达到同样标准，但固定测试不足。",
            "- 弱证据：样本不足或只有单次测试。",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze prediction model training export CSV.")
    parser.add_argument("csv_path", type=Path, help="CSV exported from the web trainer")
    parser.add_argument("--block-size", type=int, default=30, help="Rows per pre/post block when fixed sessions are unavailable")
    parser.add_argument("--out", type=Path, help="Optional markdown output path")
    args = parser.parse_args()

    rows = clean_rows(args.csv_path)
    report = analyze(rows, args.block_size)
    markdown = render_markdown(report)

    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(markdown, encoding="utf-8")
    print(markdown)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

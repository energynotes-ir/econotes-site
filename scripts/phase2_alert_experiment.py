"""Run a non-production, retrospective alert mechanics experiment."""

from __future__ import annotations

import argparse
import json
import math
from datetime import date
from pathlib import Path


THRESHOLD_PERCENT = 5.0
SYNTHETIC_POINTS = [
    {"date": "2026-01-01", "value": 100},
    {"date": "2026-01-02", "value": 101},
    {"date": "2026-01-03", "value": 107},
    {"date": "2026-01-04", "value": 108},
    {"date": "2026-01-05", "value": 112},
    {"date": "2026-01-06", "value": 106},
    {"date": "2026-01-07", "value": 107},
]
SYNTHETIC_LABELS = {
    "2026-01-02": False,
    "2026-01-03": True,
    "2026-01-04": False,
    "2026-01-05": True,
    "2026-01-06": False,
    "2026-01-07": False,
}


def evaluate(points: list[dict]) -> list[dict]:
    decisions = []
    previous = None
    for point in points:
        current_date = date.fromisoformat(point["date"])
        value = point.get("value")
        if previous and current_date <= previous[0]:
            raise ValueError("observation dates must be strictly increasing")
        valid = isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value > 0
        result = {"date": current_date.isoformat(), "eligible": False, "change_percent": None, "alert": None}
        if previous and (current_date - previous[0]).days == 1 and valid and previous[2]:
            change = 100 * (value / previous[1] - 1)
            result.update(eligible=True, change_percent=change, alert=abs(change) >= THRESHOLD_PERCENT)
        decisions.append(result)
        previous = (current_date, value, valid)
    return decisions


def summarize(decisions: list[dict], labels: dict[str, bool] | None = None) -> dict:
    eligible = [item for item in decisions if item["eligible"]]
    alerts = [item for item in eligible if item["alert"]]
    report = {
        "threshold_percent": THRESHOLD_PERCENT,
        "observations": len(decisions),
        "eligible_comparisons": len(eligible),
        "ineligible_observations": len(decisions) - len(eligible),
        "alerts": len(alerts),
        "alert_dates": [item["date"] for item in alerts],
    }
    if labels is not None:
        counts = {"tp": 0, "fp": 0, "fn": 0, "tn": 0}
        errors = []
        for item in eligible:
            if item["date"] not in labels:
                continue
            actual, predicted = labels[item["date"]], item["alert"]
            key = "tp" if actual and predicted else "fn" if actual else "fp" if predicted else "tn"
            counts[key] += 1
            if key in ("fp", "fn"):
                errors.append({"date": item["date"], "classification": key})
        report.update(counts=counts, errors=errors,
                      precision=counts["tp"] / (counts["tp"] + counts["fp"]) if counts["tp"] + counts["fp"] else None,
                      recall=counts["tp"] / (counts["tp"] + counts["fn"]) if counts["tp"] + counts["fn"] else None)
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--synthetic", action="store_true")
    group.add_argument("--snapshot", type=Path)
    args = parser.parse_args()
    if args.synthetic:
        report = summarize(evaluate(SYNTHETIC_POINTS), SYNTHETIC_LABELS)
        report.update(dataset="synthetic", limitation="Labels and observations are artificial; scores do not measure real-world performance.")
    else:
        payload = json.loads(args.snapshot.read_text(encoding="utf-8"))
        series = next(item for item in payload["items"] if item["series"]["id"] == "usd-free")
        report = summarize(evaluate(series["points"]))
        report.update(dataset="usd-free", snapshot_at=payload.get("static_snapshot_at"),
                      limitation="Retrospective USDT proxy; no independent labels or historical availability; alerts are unvalidated.")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

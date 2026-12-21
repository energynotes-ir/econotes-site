"""Inspect one public series and source with operator-supplied freshness limits."""

from __future__ import annotations

import argparse
import json
import math
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo


def assess(database_path: Path, series_id: str, now: datetime, max_observation_days: int, max_source_hours: float,
           max_running_hours: float | None = None) -> dict:
    if (now.tzinfo is None or now.utcoffset() is None or max_observation_days < 0 or not math.isfinite(max_source_hours)
            or max_source_hours <= 0 or (max_running_hours is not None and (not math.isfinite(max_running_hours) or max_running_hours <= 0))):
        raise ValueError("an aware clock and nonnegative, positive limits are required")
    path = database_path.expanduser().resolve()
    connection = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("BEGIN")
        series = connection.execute(
            "SELECT id, source_id FROM series WHERE id=?", (series_id,),
        ).fetchone()
        if not series:
            return {"series_id": series_id, "status": "unknown", "reason": "series_not_found"}
        observed = connection.execute(
            "SELECT MAX(observed_on) FROM observations WHERE series_id=?", (series_id,),
        ).fetchone()[0]
        source = connection.execute(
            "SELECT last_success_at FROM sources WHERE id=?", (series["source_id"],),
        ).fetchone()
        latest = connection.execute(
            "SELECT status, started_at FROM ingestion_runs WHERE source_id=? ORDER BY id DESC LIMIT 1",
            (series["source_id"],),
        ).fetchone()
    finally:
        connection.close()
    today = now.astimezone(ZoneInfo("Asia/Tehran")).date()
    try:
        observation_age = (today - date.fromisoformat(observed)).days if observed else None
        if observation_age is not None and observation_age < 0:
            observation_age = None
    except ValueError:
        observation_age = None
    try:
        success_at = datetime.fromisoformat(source["last_success_at"].replace("Z", "+00:00")) if source and source["last_success_at"] else None
        source_age = (now.astimezone(timezone.utc) - success_at.astimezone(timezone.utc)).total_seconds() / 3600 if success_at and success_at.tzinfo else None
        if source_age is not None and source_age < 0:
            source_age = None
    except ValueError:
        source_age = None
    observation_status = "unknown" if observation_age is None else "stale" if observation_age > max_observation_days else "fresh"
    source_status = "unknown" if source_age is None else "stale" if source_age > max_source_hours else "fresh"
    run_status = latest["status"] if latest else "unknown"
    if run_status not in ("success", "failed", "running"):
        run_status = "unknown"
    try:
        started_at = datetime.fromisoformat(latest["started_at"].replace("Z", "+00:00")) if latest and latest["started_at"] else None
        run_time_valid = bool(started_at and started_at.tzinfo and started_at.utcoffset() is not None and started_at <= now)
    except (AttributeError, TypeError, ValueError, OverflowError):
        run_time_valid = False
    running_age = (now - started_at).total_seconds() / 3600 if run_status == "running" and run_time_valid else None
    running_over_limit = running_age > max_running_hours if running_age is not None and max_running_hours is not None else None
    if not run_time_valid and run_status != "failed":
        run_status = "unknown"
    status = "attention" if "stale" in (observation_status, source_status) or run_status == "failed" or running_over_limit is True else "unknown" if "unknown" in (observation_status, source_status, run_status) or run_status == "running" else "ok"
    return {
        "series_id": series_id, "source_id": series["source_id"], "checked_at": now.isoformat(),
        "observation_date": observed, "observation_age_calendar_days_tehran": observation_age,
        "observation_status": observation_status, "max_observation_age_days": max_observation_days,
        "source_last_success_at": source["last_success_at"] if source else None, "source_age_hours": source_age,
        "source_status": source_status, "max_source_age_hours": max_source_hours,
        "latest_source_run": dict(latest) if latest else None, "latest_source_run_time_valid": run_time_valid,
        "running_age_hours": running_age, "max_running_hours": max_running_hours, "running_over_limit": running_over_limit,
        "status": status,
        "limitation": "Source run is source-wide; no release delay or contractual SLA is inferred.",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, required=True)
    parser.add_argument("--series", required=True)
    parser.add_argument("--max-observation-age-days", type=int, required=True)
    parser.add_argument("--max-source-age-hours", type=float, required=True)
    parser.add_argument("--max-running-hours", type=float)
    args = parser.parse_args()
    try:
        result = assess(args.database, args.series, datetime.now(timezone.utc), args.max_observation_age_days, args.max_source_age_hours, args.max_running_hours)
    except (sqlite3.Error, ValueError, OSError) as error:
        result = {"series_id": args.series, "status": "unknown", "reason": type(error).__name__}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit({"ok": 0, "attention": 1, "unknown": 2}[result["status"]])


if __name__ == "__main__":
    main()

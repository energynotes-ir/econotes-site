import json
import math
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo

from scripts.check_source_freshness import assess


class FreshnessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "data.db"
        self.now = datetime(2026, 12, 16, 12, tzinfo=timezone.utc)
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.executescript("""
                CREATE TABLE series (id TEXT, source_id TEXT);
                CREATE TABLE observations (series_id TEXT, observed_on TEXT);
                CREATE TABLE sources (id TEXT, last_success_at TEXT);
                CREATE TABLE ingestion_runs (id INTEGER, source_id TEXT, started_at TEXT, status TEXT);
                INSERT INTO series VALUES ('fx', 'provider');
                INSERT INTO observations VALUES ('fx', '2026-12-16');
                INSERT INTO sources VALUES ('provider', '2026-12-16T10:00:00Z');
                INSERT INTO ingestion_runs VALUES (1, 'provider', '2026-12-16T10:00:00Z', 'success');
            """)

    def tearDown(self):
        self.temp.cleanup()

    def check(self):
        return assess(self.path, "fx", self.now, 2, 4)

    def update(self, query):
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.executescript(query)

    def test_fresh_source_and_observation_are_separate(self):
        report = self.check()
        self.assertEqual((report["status"], report["observation_status"], report["source_status"]), ("ok", "fresh", "fresh"))
        self.assertEqual(report["source_age_hours"], 2)

    def test_stale_observation_and_failed_run_are_not_hidden(self):
        self.update("UPDATE observations SET observed_on='2026-12-01'; UPDATE ingestion_runs SET status='failed';")
        report = self.check()
        self.assertEqual(report["status"], "attention")
        self.assertEqual(report["observation_status"], "stale")
        self.assertEqual(report["source_status"], "fresh")
        self.assertEqual(report["latest_source_run"]["status"], "failed")

    def test_unknown_and_future_dates_are_never_marked_fresh(self):
        self.update("UPDATE sources SET last_success_at='2026-12-17T12:00:00Z'; DELETE FROM ingestion_runs;")
        report = self.check()
        self.assertEqual(report["status"], "unknown")
        self.assertEqual(report["source_status"], "unknown")
        self.update("UPDATE observations SET observed_on='2026-12-20';")
        self.assertEqual(self.check()["observation_status"], "unknown")

    def test_absent_and_in_progress_are_unknown(self):
        self.assertEqual(assess(self.path, "missing", self.now, 2, 4)["status"], "unknown")
        self.update("UPDATE ingestion_runs SET status='running';")
        self.assertEqual(self.check()["status"], "unknown")

    def test_running_limit_flags_only_a_valid_overdue_run(self):
        self.update("UPDATE ingestion_runs SET status='running';")
        overdue = assess(self.path, "fx", self.now, 2, 4, 1)
        self.assertEqual((overdue["status"], overdue["running_age_hours"], overdue["running_over_limit"]), ("attention", 2, True))
        at_limit = assess(self.path, "fx", self.now, 2, 4, 2)
        self.assertEqual((at_limit["status"], at_limit["running_over_limit"]), ("unknown", False))
        self.assertIsNone(self.check()["running_over_limit"])
        self.update("UPDATE ingestion_runs SET started_at='2026-12-17T10:00:00Z';")
        future = assess(self.path, "fx", self.now, 2, 4, 1)
        self.assertEqual(future["status"], "unknown")
        self.assertIsNone(future["running_over_limit"])

    def test_running_limit_does_not_apply_to_completed_run(self):
        report = assess(self.path, "fx", self.now, 2, 4, 1)
        self.assertEqual(report["status"], "ok")
        self.assertIsNone(report["running_age_hours"])
        self.assertIsNone(report["running_over_limit"])

    def test_success_with_invalid_or_future_start_is_unknown(self):
        for timestamp in ("2026-12-17T12:00:00Z", "2026-12-16T10:00:00", "invalid", ""):
            with self.subTest(timestamp=timestamp):
                with closing(sqlite3.connect(self.path)) as connection, connection:
                    connection.execute("UPDATE ingestion_runs SET started_at=?", (timestamp,))
                report = self.check()
                self.assertEqual(report["status"], "unknown")
                self.assertFalse(report["latest_source_run_time_valid"])

    def test_failed_run_with_invalid_time_still_requires_attention(self):
        self.update("UPDATE ingestion_runs SET status='failed', started_at='invalid';")
        report = self.check()
        self.assertEqual(report["status"], "attention")
        self.assertFalse(report["latest_source_run_time_valid"])

    def test_reads_one_snapshot_during_concurrent_ingestion(self):
        with closing(sqlite3.connect(self.path)) as connection:
            connection.execute("PRAGMA journal_mode=WAL")
        connect = sqlite3.connect
        wrote = False

        def connect_with_writer(*args, **kwargs):
            connection = connect(*args, **kwargs)

            def write_after_first_read(statement):
                nonlocal wrote
                if not wrote and statement.startswith("SELECT MAX(observed_on)"):
                    wrote = True
                    with closing(connect(self.path)) as writer, writer:
                        writer.execute("UPDATE observations SET observed_on='2026-12-01'")
                        writer.execute("UPDATE sources SET last_success_at='2026-12-01T00:00:00Z'")

            connection.set_trace_callback(write_after_first_read)
            return connection

        with patch("scripts.check_source_freshness.sqlite3.connect", side_effect=connect_with_writer):
            report = self.check()
        self.assertTrue(wrote)
        self.assertEqual((report["observation_status"], report["source_status"]), ("fresh", "fresh"))
        self.assertEqual(self.check()["status"], "attention")

    def test_invalid_limits_and_naive_clock_are_rejected(self):
        with self.assertRaises(ValueError):
            assess(self.path, "fx", self.now.replace(tzinfo=None), 2, 4)
        with self.assertRaises(ValueError):
            assess(self.path, "fx", self.now, 2, math.nan)
        for limit in (0, -1, math.nan, math.inf):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                assess(self.path, "fx", self.now, 2, 4, limit)

    def test_missing_database_is_not_created(self):
        missing = self.path.parent / "missing.db"
        with self.assertRaises(sqlite3.OperationalError):
            assess(missing, "fx", self.now, 2, 4)
        self.assertFalse(missing.exists())

    def test_command_reports_distinct_monitoring_exit_codes(self):
        now = datetime.now(timezone.utc)
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.execute("UPDATE observations SET observed_on=?", (now.astimezone(ZoneInfo("Asia/Tehran")).date().isoformat(),))
            connection.execute("UPDATE sources SET last_success_at=?", (now.isoformat(),))
            connection.execute("UPDATE ingestion_runs SET started_at=?", (now.isoformat(),))
        script = Path(__file__).resolve().with_name("check_source_freshness.py")
        command = [sys.executable, str(script), "--database", str(self.path), "--series", "fx",
                   "--max-observation-age-days", "2", "--max-source-age-hours", "4"]

        def invoke(arguments):
            result = subprocess.run(arguments, capture_output=True, text=True, check=False, timeout=10)
            return result.returncode, json.loads(result.stdout)

        code, report = invoke(command)
        self.assertEqual((code, report["status"]), (0, "ok"))
        self.update("UPDATE ingestion_runs SET status='failed';")
        code, report = invoke(command)
        self.assertEqual((code, report["status"], report["latest_source_run"]["status"]), (1, "attention", "failed"))
        missing = command.copy()
        missing[missing.index("fx")] = "missing"
        code, report = invoke(missing)
        self.assertEqual((code, report["status"], report["reason"]), (2, "unknown", "series_not_found"))
        invalid = command.copy()
        invalid[-1] = "nan"
        code, report = invoke(invalid)
        self.assertEqual((code, report["status"], report["reason"]), (2, "unknown", "ValueError"))


if __name__ == "__main__":
    unittest.main()

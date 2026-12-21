"""Regression checks for the reviewed phase-0 static data contract."""

import json
import math
import unittest
from datetime import date, datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = ROOT / "public/data/api/v1/dashboard-data.json"

EXPECTED_SERIES = {
    "usd-free": ("تومان", "daily", "wallex-usdt"),
    "usd-official": ("تومان", "daily", "cbi-ets"),
    "usd-real": ("شاخص؛ ماه اول=۱۰۰", "monthly", "derived-real-fx"),
    "cpi-mom-cbi": ("درصد ماهانه", "monthly", "cbi-cpi-release"),
    "cpi-yoy-cbi": ("درصد نقطه‌به‌نقطه", "monthly", "cbi-cpi-release"),
    "liquidity": ("هزار میلیارد ریال", "quarterly", "mefa-monetary"),
    "base-money": ("هزار میلیارد ریال", "quarterly", "mefa-monetary"),
    "omo-repo": ("همت", "weekly", "ibena-omo"),
    "yield": ("درصد سالانه", "daily", "ifb-ytm"),
    "yield-history": ("درصد سالانه", "daily", "ifb-ytm-history"),
    "tedpix": ("واحد", "daily", "tsetmc"),
    "gold": ("تومان / گرم", "daily", "tgju-metals"),
    "gold-world": ("دلار / اونس تروا", "daily", "tgju-metals"),
    "cpi-ir-cbi": ("شاخص · پایه ۱۴۰۰=۱۰۰", "monthly", "cbi-tsd-monthly"),
}


def _parse_timestamp(value: str) -> None:
    if len(value) == 10:
        date.fromisoformat(value)
    else:
        datetime.fromisoformat(value.replace("Z", "+00:00"))


class Phase0CatalogContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with SNAPSHOT.open(encoding="utf-8") as snapshot_file:
            cls.snapshot = json.load(snapshot_file)
        cls.by_id = {item["series"]["id"]: item for item in cls.snapshot["items"]}

    def test_reviewed_series_have_the_expected_identity_and_measurement_contract(self):
        self.assertTrue(self.snapshot.get("static_snapshot_at"))
        _parse_timestamp(self.snapshot["static_snapshot_at"])
        for series_id, expected in EXPECTED_SERIES.items():
            with self.subTest(series_id=series_id):
                self.assertIn(series_id, self.by_id)
                series = self.by_id[series_id]["series"]
                self.assertTrue(series.get("title"))
                self.assertTrue(series.get("description"))
                self.assertEqual(
                    (series["unit"], series["frequency"], series["source_id"]),
                    expected,
                )

    def test_every_public_series_has_a_complete_display_contract(self):
        allowed_frequencies = {"daily", "weekly", "monthly", "quarterly"}
        allowed_groups = {"markets", "metals", "currency", "rates", "money", "prices"}
        self.assertGreaterEqual(len(self.by_id), 1)
        for series_id, item in self.by_id.items():
            with self.subTest(series_id=series_id):
                series = item["series"]
                self.assertTrue(series_id)
                for field in ("title", "description", "unit", "frequency", "source_id", "group_id"):
                    self.assertIsInstance(series.get(field), str)
                    self.assertTrue(series[field].strip())
                self.assertIn(series["frequency"], allowed_frequencies)
                self.assertIn(series["group_id"], allowed_groups)
                points = item.get("points")
                self.assertIsInstance(points, list)
                self.assertGreater(len(points), 0)
                dates = [point["date"] for point in points]
                self.assertEqual(dates, sorted(set(dates)))
                for point in points:
                    date.fromisoformat(point["date"])
                    self.assertIsInstance(point["value"], (int, float))
                    self.assertTrue(math.isfinite(point["value"]))

    def test_observations_are_ordered_unique_finite_and_timestamp_fields_are_nullable(self):
        for series_id in EXPECTED_SERIES:
            with self.subTest(series_id=series_id):
                points = self.by_id[series_id]["points"]
                dates = [point["date"] for point in points]
                self.assertEqual(dates, sorted(set(dates)))
                for point in points:
                    date.fromisoformat(point["date"])
                    self.assertIsInstance(point["value"], (int, float))
                    self.assertTrue(math.isfinite(point["value"]))
                    for field in ("source_published_at", "retrieved_at"):
                        stamp = point.get(field)
                        self.assertTrue(stamp is None or isinstance(stamp, str) and stamp)
                        if stamp:
                            _parse_timestamp(stamp)
                            self.assertNotEqual(stamp, self.snapshot["static_snapshot_at"])

    def test_pilot_pair_counts_follow_level_intersection_then_native_changes(self):
        def shared_change_count(left_id, right_id, start_date):
            left = {
                point["date"]: point["value"]
                for point in self.by_id[left_id]["points"]
                if point["date"] >= start_date
            }
            right = {
                point["date"]: point["value"]
                for point in self.by_id[right_id]["points"]
                if point["date"] >= start_date
            }
            dates = sorted(left.keys() & right.keys())
            return dates, max(0, len(dates) - 1)

        market_dates, market_changes = shared_change_count(
            "usd-free", "tedpix", "2025-12-01"
        )
        self.assertEqual((len(market_dates), market_changes), (242, 241))
        self.assertEqual((market_dates[0], market_dates[-1]), ("2025-12-01", "2026-12-01"))

        macro_dates, macro_changes = shared_change_count(
            "liquidity", "cpi-ir-cbi", "0000-01-01"
        )
        self.assertEqual((len(macro_dates), macro_changes), (20, 19))
        self.assertEqual((macro_dates[0], macro_dates[-1]), ("2021-06-21", "2026-03-20"))


if __name__ == "__main__":
    unittest.main()

import math
import unittest
from datetime import date, timedelta

from export_indicator_demo import calculate, project_files


class IndicatorTests(unittest.TestCase):
    def points(self, prices):
        start = date(2026, 1, 1)
        return [{"date": (start + timedelta(days=i)).isoformat(), "value": p} for i, p in enumerate(prices)]

    def test_full_window_requires_31_prices(self):
        rows = calculate(self.points([100] * 31))
        self.assertTrue(all(row["volatility_30d_pct"] is None for row in rows[:30]))
        self.assertEqual(rows[-1]["volatility_30d_pct"], 0)

    def test_percent_sample_deviation(self):
        prices = [100.0]
        for i in range(30):
            prices.append(prices[-1] * math.exp((1 if i % 2 else -1) / 100))
        self.assertAlmostEqual(calculate(self.points(prices))[-1]["volatility_30d_pct"], math.sqrt(30 / 29), places=10)

    def test_gap_resets_return_and_window(self):
        points = self.points([100] * 65)
        del points[32]
        rows = calculate(points)
        self.assertIsNone(rows[32]["return_pct"])
        self.assertTrue(all(row["volatility_30d_pct"] is None for row in rows[32:62]))
        self.assertEqual(rows[62]["volatility_30d_pct"], 0)

    def test_no_future_leakage(self):
        past = self.points([100 + i for i in range(35)])
        full = past + [{"date": "2026-02-06", "value": 10000}]
        self.assertEqual(calculate(past), calculate(full)[:len(past)])

    def test_drawdown_from_observed_peak(self):
        rows = calculate(self.points([100, 120, 90]))
        self.assertAlmostEqual(rows[-1]["drawdown_pct"], -25)

    def test_invalid_and_duplicate_prices_fail(self):
        for value in [0, -2, math.nan, math.inf]:
            with self.assertRaises(ValueError):
                calculate(self.points([value]))
        with self.assertRaises(ValueError):
            calculate(self.points([100]) * 2)

    def test_project_contains_model_and_comparison_charts(self):
        files = project_files(calculate(self.points([100] * 31)), "2026-02-01")
        self.assertIn("EcoNotes.SemanticModel/model.bim", files)
        self.assertEqual(sum(path.endswith("visual.json") for path in files), 7)
        self.assertIn("Table.FromRecords", files["EcoNotes.SemanticModel/model.bim"])


if __name__ == "__main__":
    unittest.main()

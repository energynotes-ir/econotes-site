import unittest

from scripts.phase2_alert_experiment import SYNTHETIC_LABELS, SYNTHETIC_POINTS, evaluate, summarize


class AlertExperimentTests(unittest.TestCase):
    def test_synthetic_error_accounting(self):
        report = summarize(evaluate(SYNTHETIC_POINTS), SYNTHETIC_LABELS)
        self.assertEqual(report["counts"], {"tp": 1, "fp": 1, "fn": 1, "tn": 3})
        self.assertEqual(report["precision"], 0.5)
        self.assertEqual(report["recall"], 0.5)
        self.assertEqual(report["errors"], [{"date": "2026-01-05", "classification": "fn"}, {"date": "2026-01-06", "classification": "fp"}])

    def test_gap_and_invalid_value_do_not_bridge(self):
        points = [{"date": "2026-01-01", "value": 100}, {"date": "2026-01-03", "value": 120},
                  {"date": "2026-01-04", "value": 0}, {"date": "2026-01-05", "value": 110},
                  {"date": "2026-01-06", "value": 120}]
        decisions = evaluate(points)
        self.assertEqual([item["eligible"] for item in decisions], [False, False, False, False, True])
        self.assertTrue(decisions[-1]["alert"])

    def test_future_points_do_not_change_previous_results(self):
        self.assertEqual(evaluate(SYNTHETIC_POINTS[:4]), evaluate(SYNTHETIC_POINTS)[:4])

    def test_duplicate_or_unordered_dates_rejected(self):
        with self.assertRaises(ValueError):
            evaluate([SYNTHETIC_POINTS[1], SYNTHETIC_POINTS[1]])

    def test_unlabelled_history_has_no_precision_or_recall(self):
        report = summarize(evaluate(SYNTHETIC_POINTS))
        self.assertNotIn("counts", report)
        self.assertNotIn("precision", report)

    def test_empty_denominators_are_unknown(self):
        report = summarize(evaluate(SYNTHETIC_POINTS[:2]), {"2026-01-02": False})
        self.assertIsNone(report["precision"])
        self.assertIsNone(report["recall"])


if __name__ == "__main__":
    unittest.main()

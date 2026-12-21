import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PALETTE = ROOT / "src/app/palette.css"
ENTERPRISE = ROOT / "src/app/enterprise.css"
THEME = ROOT / "src/lib/theme.ts"
SYNC = ROOT / "scripts/sync_brand_assets.py"
CHART = ROOT / "src/components/chart.tsx"


class PaletteContractTests(unittest.TestCase):
    def test_palette_source_contains_required_tokens(self):
        text = PALETTE.read_text(encoding="utf-8")
        required = {
            "--ec-color-cream",
            "--ec-color-blush",
            "--ec-color-panel",
            "--ec-color-panel-2",
            "--ec-color-line",
            "--ec-color-charcoal",
            "--ec-color-muted",
            "--ec-color-faint",
            "--ec-color-mint",
            "--ec-color-coral",
            "--ec-color-sage",
            "--ec-color-violet",
            "--ec-color-orange",
            "--ec-color-grid",
            "--ec-color-accent-ink",
            "--ec-color-danger-ink",
            "--ec-color-on-orange",
        }
        found = set(re.findall(r"(--ec-color-[a-z0-9-]+)\s*:", text))
        self.assertEqual(required, found)
        self.assertGreaterEqual(len(re.findall(r"#[0-9A-Fa-f]{6}", text)), len(required))

    def test_runtime_consumers_use_palette_aliases(self):
        enterprise = ENTERPRISE.read_text(encoding="utf-8")
        theme = THEME.read_text(encoding="utf-8")
        sync = SYNC.read_text(encoding="utf-8")
        for alias in (
            "--bg: var(--ec-color-cream)",
            "--side: var(--ec-color-blush)",
            "--panel: var(--ec-color-panel)",
            "--text: var(--ec-color-charcoal)",
            "--mint: var(--ec-color-mint)",
        ):
            self.assertIn(alias, enterprise)
        self.assertIn("resolveThemeColor", theme)
        self.assertIn("cssColor", theme)
        self.assertIn("palette.css", sync)

    def test_chart_series_colors_are_resolved_before_echarts(self):
        chart = CHART.read_text(encoding="utf-8")
        self.assertIn("lineStyle: { color: resolvedColor", chart)
        self.assertIn("const resolvedComparisonColor", chart)
        self.assertNotIn("lineStyle: { color, width", chart)

    def test_chart_signal_colors_remain_distinguishable_from_panel(self):
        values = dict(re.findall(r"(--ec-color-[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})", PALETTE.read_text(encoding="utf-8")))

        def luminance(color):
            channels = [int(color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
            linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
            return sum(value * weight for value, weight in zip(linear, (0.2126, 0.7152, 0.0722)))

        background = luminance(values["--ec-color-panel"])
        for name in ("--ec-color-sage", "--ec-color-orange", "--ec-color-violet", "--ec-color-charcoal"):
            foreground = luminance(values[name])
            contrast = (max(foreground, background) + 0.05) / (min(foreground, background) + 0.05)
            self.assertGreaterEqual(contrast, 3, name)

        orange = luminance(values["--ec-color-coral"])
        button_ink = luminance(values["--ec-color-on-orange"])
        self.assertGreaterEqual((orange + 0.05) / (button_ink + 0.05), 4.5)


if __name__ == "__main__":
    unittest.main()

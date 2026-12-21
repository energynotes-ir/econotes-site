import tempfile
import unittest
from pathlib import Path

from scripts.sync_brand_assets import read_palette, replace_palette_colors, sync_assets


class BrandAssetSyncTests(unittest.TestCase):
    def test_palette_replacement_uses_current_token_values(self):
        with tempfile.TemporaryDirectory() as directory:
            palette = Path(directory) / "palette.css"
            palette.write_text(":root { --ec-color-cream: #010203; --ec-color-blush: #040506; --ec-color-panel: #070809; --ec-color-line: #0A0B0C; --ec-color-charcoal: #0D0E0F; --ec-color-muted: #101112; --ec-color-mint: #131415; }", encoding="utf-8")
            values = read_palette(palette)
            asset = '<rect fill="#ABCDEF" data-palette-fill="cream" stroke="#ABCDEF" data-palette-stroke="line"/><circle fill="#ABCDEF" data-palette-fill="mint"/>'
            updated = replace_palette_colors(asset, values)
            self.assertEqual(updated, '<rect fill="#010203" data-palette-fill="cream" stroke="#0A0B0C" data-palette-stroke="line"/><circle fill="#131415" data-palette-fill="mint"/>')
            values["--ec-color-cream"] = "#171819"
            self.assertIn('fill="#171819" data-palette-fill="cream"', replace_palette_colors(updated, values))

    def test_current_assets_are_synchronized(self):
        changed = sync_assets()
        self.assertEqual(changed, [])


if __name__ == "__main__":
    unittest.main()

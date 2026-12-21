"""Synchronize static logo assets with the central EcoNotes palette."""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PALETTE = ROOT / "src/app/palette.css"
ASSETS = (ROOT / "public/econotes-logo.svg", ROOT / "src/app/icon.svg")
TOKEN_NAMES = {
    "cream": "--ec-color-cream",
    "blush": "--ec-color-blush",
    "panel": "--ec-color-panel",
    "line": "--ec-color-line",
    "charcoal": "--ec-color-charcoal",
    "muted": "--ec-color-muted",
    "mint": "--ec-color-mint",
}


def read_palette(path: Path = PALETTE) -> dict[str, str]:
    text = path.read_text(encoding="utf-8")
    values = dict(re.findall(r"(--ec-color-[\w-]+)\s*:\s*(#[0-9A-Fa-f]{6})", text))
    missing = [token for token in TOKEN_NAMES.values() if token not in values]
    if missing:
        raise ValueError(f"Palette is missing required tokens: {', '.join(missing)}")
    return values


def replace_palette_colors(text: str, values: dict[str, str]) -> str:
    def replace(match: re.Match[str]) -> str:
        tag = match.group(0)
        for attribute, name in re.findall(r'data-palette-(fill|stroke)="([a-z]+)"', tag):
            color = values[TOKEN_NAMES[name]]
            tag, count = re.subn(rf'(?<![\w-]){attribute}="#[0-9A-Fa-f]{{6}}"', f'{attribute}="{color}"', tag)
            if count != 1:
                raise ValueError(f"Missing {attribute} color for palette token {name}")
        return tag

    return re.sub(r"<[^>]+>", replace, text)


def sync_assets(palette_path: Path = PALETTE, assets: tuple[Path, ...] = ASSETS) -> list[Path]:
    values = read_palette(palette_path)
    changed: list[Path] = []
    for asset in assets:
        original = asset.read_text(encoding="utf-8")
        updated = replace_palette_colors(original, values)
        if updated != original:
            asset.write_text(updated, encoding="utf-8")
            changed.append(asset)
    return changed


if __name__ == "__main__":
    changed = sync_assets()
    print("updated: " + ", ".join(str(path.relative_to(ROOT)) for path in changed) if changed else "brand assets already synchronized")

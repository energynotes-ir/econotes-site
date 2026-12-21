"""Build the experimental FX volatility dataset and an offline Power BI project.

Uses only the published snapshot, never the ML workspace or private database.
The PBIP contains an embedded data snapshot so opening it needs no gateway.
"""
from __future__ import annotations

import csv
import io
import json
import math
import statistics
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/"
FIELDS = ["date", "price_toman", "return_pct", "volatility_30d_pct", "drawdown_pct"]


def calculate(points: list[dict]) -> list[dict]:
    """Sample SD of 30 consecutive one-calendar-day log returns, in percent.

    No filling, interpolation, annualization, full-sample ranking or fitting.
    Gaps reset both the return and the rolling window; drawdown remains relative
    to the observed historical high. Invalid/duplicate input fails explicitly.
    """
    ordered = sorted(points, key=lambda p: p["date"])
    rows, window = [], []
    previous = None
    peak = 0.0
    for point in ordered:
        day, price = date.fromisoformat(point["date"]), float(point["value"])
        if not math.isfinite(price) or price <= 0:
            raise ValueError(f"Invalid FX price on {day}")
        if previous and day == previous[0]:
            raise ValueError(f"Duplicate FX date: {day}")
        change = None
        if previous and (day - previous[0]).days == 1:
            change = 100 * math.log(price / previous[1])
            window.append(change)
            window = window[-30:]
        else:
            window = []
        peak = max(peak, price)
        rows.append(dict(zip(FIELDS, [day.isoformat(), price, change,
            statistics.stdev(window) if len(window) == 30 else None,
            100 * (price / peak - 1)])))
        previous = day, price
    return rows


def encode_json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def project_files(rows: list[dict], snapshot: str | None) -> dict[str, str]:
    """Generate supported PBIR and TMSL definitions; Desktop validation pending."""
    table = "FX"
    embedded = json.dumps(rows, separators=(",", ":"), allow_nan=False).replace('"', '""')
    query = ["let", f'    Source = Table.FromRecords(Json.Document("{embedded}")),',
        '    Typed = Table.TransformColumnTypes(Source, {{"date", type date}, {"price_toman", type number}, {"return_pct", type number}, {"volatility_30d_pct", type number}, {"drawdown_pct", type number}}, "en-US")',
        "in", "    Typed"]
    measures = [
        ("نوسان روزانه", "MAX(FX[volatility_30d_pct])", '0.00"٪"'),
        ("قیمت تتر", "MAX(FX[price_toman])", '#,0" تومان"'),
        ("بازده روزانه", "MAX(FX[return_pct])", '0.00"٪"'),
        ("افت از اوج", "MAX(FX[drawdown_pct])", '0.00"٪"'),
        ("آخرین نوسان", 'VAR d = MAX(FX[date]) RETURN CALCULATE(MAX(FX[volatility_30d_pct]), FX[date] = d)', '0.00"٪"'),
        ("آخرین قیمت", 'VAR d = MAX(FX[date]) RETURN CALCULATE(MAX(FX[price_toman]), FX[date] = d)', '#,0" تومان"'),
        ("آخرین تاریخ داده", "MAX(FX[date])", "yyyy-MM-dd"),
    ]
    model = {"name": "EcoNotesFX", "compatibilityLevel": 1567, "model": {
        "culture": "en-US", "defaultPowerBIDataSourceVersion": "powerBI_V3",
        "tables": [{"name": table, "columns": [{"name": field, "sourceColumn": field,
            "dataType": "dateTime" if field == "date" else "double", "summarizeBy": "none",
            "formatString": "yyyy-MM-dd" if field == "date" else "#,0.00"} for field in FIELDS],
            "measures": [{"name": name, "expression": expr, "formatString": fmt} for name, expr, fmt in measures],
            "partitions": [{"name": table, "mode": "import", "source": {"type": "m", "expression": query}}]}]}}

    def column(name):
        return {"Column": {"Expression": {"SourceRef": {"Entity": table}}, "Property": name}}

    def measure(name):
        return {"Measure": {"Expression": {"SourceRef": {"Entity": table}}, "Property": name}}

    def projection(field, name):
        return {"field": field, "queryRef": f"FX.{name}", "nativeQueryRef": name}

    def literal(value):
        return {"expr": {"Literal": {"Value": value}}}

    files = {}

    def put(path, value):
        files[path] = encode_json(value)

    put("EcoNotes.pbip", {"version": "1.0", "artifacts": [{"report": {"path": "EcoNotes.Report"}}], "settings": {"enableAutoRecovery": True}})
    put("EcoNotes.SemanticModel/definition.pbism", {"version": "1.0", "settings": {}})
    put("EcoNotes.SemanticModel/model.bim", model)
    put("EcoNotes.Report/definition.pbir", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json", "version": "4.0", "datasetReference": {"byPath": {"path": "../EcoNotes.SemanticModel"}}})
    put("EcoNotes.Report/definition/version.json", {"$schema": SCHEMA + "versionMetadata/1.0.0/schema.json", "version": "4.0.0"})
    put("EcoNotes.Report/definition/report.json", {"$schema": SCHEMA + "report/1.0.0/schema.json", "themeCollection": {"baseTheme": {"name": "CY24SU06", "reportVersionAtImport": "5.55", "type": "SharedResources"}}, "layoutOptimization": "None"})
    put("EcoNotes.Report/definition/pages/pages.json", {"$schema": SCHEMA + "pagesMetadata/1.0.0/schema.json", "pageOrder": ["FXVolatility"], "activePageName": "FXVolatility"})
    page_root = "EcoNotes.Report/definition/pages/FXVolatility/"
    put(page_root + "page.json", {"$schema": SCHEMA + "page/1.0.0/schema.json", "name": "FXVolatility", "displayName": "نوسان دلار آزاد · آزمایشی", "displayOption": "FitToPage", "width": 1280, "height": 1000})

    def visual(name, kind, x, y, width, height, state, title):
        config = {"visualType": kind, "query": {"queryState": state}, "visualContainerObjects": {"title": [{"properties": {"show": literal("true"), "text": literal("'" + title.replace("'", "''") + "'")}}]}}
        if kind == "lineChart":
            config["query"]["sortDefinition"] = {"sort": [{"field": column("date"), "direction": "Ascending"}]}
        put(page_root + f"visuals/{name}/visual.json", {"$schema": SCHEMA + "visualContainer/1.0.0/schema.json", "name": name,
            "position": {"x": x, "y": y, "z": 0, "width": width, "height": height}, "visual": config})

    for i, (name, title) in enumerate([("آخرین قیمت", "تتر · تومان"), ("آخرین نوسان", "نوسان روزانه · پنجره ۳۰ روز"), ("آخرین تاریخ داده", "آخرین تاریخ مشاهده")]):
        visual(f"summary{i}", "card", 24 + 416 * i, 16, 400, 100,
            {"Values": {"projections": [projection(measure(name), name)]}}, title)
    visual("dateRange", "slicer", 24, 128, 1232, 80,
        {"Values": {"projections": [projection(column("date"), "date")]}}, "بازهٔ زمانی")
    for i, (name, title) in enumerate([("نوسان روزانه", "نوسان بازده روزانه · درصد · برآورد ۳۰روزه"), ("قیمت تتر", "قیمت پایانی تتر · تومان"), ("افت از اوج", "افت از بیشترین قیمت مشاهده‌شده · درصد")]):
        visual(f"history{i}", "lineChart", 24, 224 + 248 * i, 1232, 232,
            {"Category": {"projections": [projection(column("date"), "date")]}, "Y": {"projections": [projection(measure(name), name)]}}, title)
    files["SNAPSHOT.txt"] = f"Experimental FX volatility, not a validated financial stress index.\nSource: Wallex USDT/TMN via EcoNotes public snapshot.\nSnapshot: {snapshot}\nLast observation: {rows[-1]['date']}\nDaily log returns × 100; sample SD, trailing 30 calendar days. Gaps reset window. Not annualized.\nOpen in Power BI Desktop, Refresh to import embedded data, inspect visuals, publish.\nGenerated definitions have not been opened in Power BI Desktop in this environment.\n"
    put("EcoNotes-theme.json", {"name": "EcoNotes", "dataColors": ["#1E40AF", "#0F766E", "#B45309", "#B42318"],
        "background": "#FFFFFF", "foreground": "#172B4D", "tableAccent": "#1E40AF"})
    return files


def export_demo(snapshot_path: Path, output: Path, project: Path) -> dict:
    bundle = json.loads(snapshot_path.read_text())
    item = next(x for x in bundle["items"] if x["series"]["id"] in ("usd-free", "usd-free-wallex"))
    if item["series"]["source_id"] != "wallex-usdt" or item["series"]["unit"] != "تومان":
        raise ValueError("Demo requires the approved Wallex USDT/TMN series in toman")
    rows = calculate(item["points"])
    if not any(row["volatility_30d_pct"] is not None for row in rows):
        raise ValueError("Not enough consecutive daily observations")
    snapshot = bundle.get("static_snapshot_at")
    metadata = {"id": "fx-volatility-30d", "snapshot_at": snapshot,
        "last_observation": rows[-1]["date"], "observations": len(rows),
        "valid_estimates": sum(r["volatility_30d_pct"] is not None for r in rows),
        "latest": rows[-1], "source_id": item["series"]["source_id"],
        "method": "sample SD of 30 consecutive daily log returns × 100; not annualized"}
    output.mkdir(parents=True, exist_ok=True)
    (output / "fx-volatility-30d.json").write_text(encode_json(metadata))
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=FIELDS)
    writer.writeheader()
    writer.writerows(rows)
    (output / "fx-volatility-30d.csv").write_text("\ufeff" + stream.getvalue(), encoding="utf-8")
    files = project_files(rows, snapshot)
    for name, content in files.items():
        target = project / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
    with zipfile.ZipFile(output / "econotes-powerbi-demo.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            # Stable archive: rebuilding an unchanged snapshot must not dirty Git.
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, content)
    return metadata


if __name__ == "__main__":
    result = export_demo(ROOT / "public/data/api/v1/dashboard-data.json", ROOT / "public/data/indicators", ROOT / "powerbi/fx-volatility")
    print(json.dumps(result, ensure_ascii=False, indent=2))

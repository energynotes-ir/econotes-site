"""Download selected annual Iranian macro series from World Bank Data360."""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
URL = "https://data360api.worldbank.org/data360/data"
SERIES = {
    "NY_GDP_MKTP_KD_ZG": ("رشد تولید ناخالص داخلی", "رشد حقیقی سالانه", "درصد", "growth"),
    "NY_GDP_MKTP_CN": ("تولید ناخالص داخلی اسمی", "به قیمت‌های جاری و پول ملی", "هزار میلیارد ریال جاری", "growth"),
    "NY_GDP_MKTP_KN": ("تولید ناخالص داخلی حقیقی", "به قیمت ثابت؛ سال پایه در فرادادهٔ ملی بررسی شود", "هزار میلیارد ریال ثابت", "growth"),
    "NY_GDP_PCAP_CD": ("GDP سرانه · جاری", "تولید ناخالص داخلی سرانه به دلار جاری آمریکا؛ برای مقایسهٔ اسمی بین کشورها", "دلار جاری به ازای نفر", "income"),
    "NY_GDP_PCAP_KD": ("GDP سرانه · حقیقی", "تولید ناخالص داخلی سرانه به دلار ثابت؛ سال پایهٔ سری WDI را در مقایسه نگه دارید", "دلار ثابت ۲۰۱۵ به ازای نفر", "income"),
    "NY_GDP_PCAP_KD_ZG": ("رشد GDP سرانه", "رشد سالانهٔ GDP سرانه به قیمت ثابت؛ با رشد جمعیت و تولید کل متفاوت است", "درصد", "income"),
    "NY_GDP_PCAP_PP_CD": ("GDP سرانه · PPP جاری", "تولید ناخالص داخلی سرانه بر پایهٔ برابری قدرت خرید به دلار بین‌المللی جاری", "دلار بین‌المللی جاری به ازای نفر", "income"),
    "NY_GDP_PCAP_PP_KD": ("GDP سرانه · PPP حقیقی", "تولید ناخالص داخلی سرانه بر پایهٔ PPP به دلار بین‌المللی ثابت؛ پایهٔ ۲۰۲۱", "دلار بین‌المللی ثابت ۲۰۲۱ به ازای نفر", "income"),
    "NY_GNP_PCAP_CD": ("GNI سرانه · جاری", "درآمد ناخالص ملی سرانه به دلار جاری آمریکا؛ با GDP سرانه یکی نیست", "دلار جاری به ازای نفر", "income"),
    "NY_GNP_PCAP_PP_CD": ("GNI سرانه · PPP جاری", "درآمد ناخالص ملی سرانه بر پایهٔ PPP؛ با GDP سرانه یکی نیست", "دلار بین‌المللی جاری به ازای نفر", "income"),
    "PA_NUS_PPP": ("ضریب تبدیل PPP", "واحد پول ملی به ازای یک دلار بین‌المللی در تولید ناخالص داخلی؛ نرخ ارز بازار نیست", "واحد پول ملی به ازای دلار بین‌المللی", "income"),
    "SP_POP_TOTL": ("جمعیت کل", "جمعیت برآوردشدهٔ کل کشور در میانهٔ سال؛ برای تفسیر شاخص‌های سرانه", "نفر", "demography"),
    "SP_POP_GROW": ("رشد جمعیت", "رشد سالانهٔ جمعیت برآوردشده؛ با رشد GDP سرانه یکی نیست", "درصد", "demography"),
    "NY_GDP_DEFL_KD_ZG": ("GDP deflator", "تغییر سالانهٔ شاخص ضمنی قیمت GDP؛ با CPI خانوار یکی نیست", "درصد", "prices"),
    "NE_GDI_FTOT_KN": ("تشکیل سرمایه ثابت ناخالص حقیقی", "به قیمت ثابت؛ سال پایه در فرادادهٔ ملی بررسی شود", "هزار میلیارد ریال ثابت", "growth"),
    "NE_CON_PRVT_KN": ("مصرف نهایی حقیقی بخش خصوصی", "مصرف خانوار و نهادهای غیرانتفاعی؛ قیمت ثابت", "هزار میلیارد ریال ثابت", "growth"),
    "SL_UEM_TOTL_ZS": ("نرخ بیکاری", "کل، برآورد مدل‌شدهٔ سازمان بین‌المللی کار", "درصد نیروی کار", "labor"),
    "SL_TLF_CACT_ZS": ("نرخ مشارکت اقتصادی", "جمعیت ۱۵ سال و بیشتر؛ برآورد مدل‌شدهٔ سازمان بین‌المللی کار", "درصد جمعیت ۱۵ سال و بیشتر", "labor"),
    "SL_EMP_TOTL_SP_ZS": ("نسبت اشتغال به جمعیت", "جمعیت ۱۵ سال و بیشتر؛ برآورد مدل‌شدهٔ سازمان بین‌المللی کار", "درصد جمعیت ۱۵ سال و بیشتر", "labor"),
    "NE_EXP_GNFS_ZS": ("صادرات کالا و خدمات", "سهم صادرات کالا و خدمات از تولید ناخالص داخلی؛ معادل صادرات گمرکی کالا نیست", "درصد GDP", "trade"),
    "NE_IMP_GNFS_ZS": ("واردات کالا و خدمات", "سهم واردات کالا و خدمات از تولید ناخالص داخلی؛ معادل واردات گمرکی کالا نیست", "درصد GDP", "trade"),
    "NE_EXP_GNFS_CD": ("ارزش صادرات کالا و خدمات", "دلار جاری؛ شامل خدمات و متفاوت با آمار گمرکی کالا", "میلیارد دلار جاری", "trade"),
    "NE_IMP_GNFS_CD": ("ارزش واردات کالا و خدمات", "دلار جاری؛ شامل خدمات و متفاوت با آمار گمرکی کالا", "میلیارد دلار جاری", "trade"),
}


def fetch_series(session: requests.Session, code: str) -> list[dict]:
    rows: dict[str, dict] = {}
    offset = 0
    indicator = f"WB_WDI_{code}"
    while True:
        response = session.get(URL, params={"DATABASE_ID": "WB_WDI", "INDICATOR": indicator, "REF_AREA": "IRN", "skip": offset}, timeout=30)
        response.raise_for_status()
        payload = response.json()
        values = payload.get("value")
        if not isinstance(values, list):
            raise ValueError(f"Unexpected Data360 response for {code}")
        for row in values:
            year = str(row.get("TIME_PERIOD", ""))
            if row.get("REF_AREA") != "IRN" or row.get("INDICATOR") != indicator or row.get("FREQ") != "A" or not year.isascii() or not year.isdigit() or len(year) != 4:
                raise ValueError(f"Unexpected observation identity for {code}")
            if row.get("OBS_VALUE") is None:
                continue
            value = float(row["OBS_VALUE"])
            if code in {"NY_GDP_MKTP_CN", "NY_GDP_MKTP_KN", "NE_GDI_FTOT_KN", "NE_CON_PRVT_KN"}:
                value /= 1_000_000_000_000
            elif code in {"NE_EXP_GNFS_CD", "NE_IMP_GNFS_CD"}:
                value /= 1_000_000_000
            if not math.isfinite(value) or year in rows:
                raise ValueError(f"Invalid or duplicate observation for {code} in {year}")
            observation = {"year": year, "value": value}
            if isinstance(row.get("OBS_STATUS"), str) and row["OBS_STATUS"]:
                observation["source_status"] = row["OBS_STATUS"]
            if isinstance(row.get("OBS_CONF"), str) and row["OBS_CONF"]:
                observation["source_confidence"] = row["OBS_CONF"]
            rows[year] = observation
        offset += len(values)
        if offset >= int(payload.get("count", 0)):
            break
        if not values:
            raise ValueError(f"Incomplete pagination for {code}")
    if not rows:
        raise ValueError(f"No annual data for {code}")
    return [rows[year] for year in sorted(rows)]


def export() -> None:
    session = requests.Session()
    items = []
    for code, (title, description, unit, group) in SERIES.items():
        items.append({"id": code, "title": title, "description": description, "unit": unit,
                      "group": group, "points": fetch_series(session, code)})
    payload = {"source": "World Bank Data360 · World Development Indicators", "retrieved_at": datetime.now(timezone.utc).isoformat(), "items": items}
    output = ROOT / "public/data/macro/world-bank.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(json.dumps({item["id"]: item["points"][-1]["year"] for item in items}, ensure_ascii=False))


if __name__ == "__main__":
    export()

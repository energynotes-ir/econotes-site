"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import Chart from "./chart";
import { downloadCsv, formatNumber } from "@/lib/data";
import { normalizedWorldBankComparison, worldBankPrecision, worldBankSeriesEvidence, worldBankSeriesKind } from "@/lib/world-bank-macro";
import { chartColors } from "@/lib/theme";
import snapshot from "../../public/data/macro/world-bank.json";

const groups = [
  { id: "growth", title: "رشد و سرمایه‌گذاری" },
  { id: "income", title: "درآمد و قدرت خرید" },
  { id: "demography", title: "جمعیت" },
  { id: "prices", title: "قیمت‌های کلان" },
  { id: "labor", title: "بازار کار" },
  { id: "trade", title: "تجارت خارجی" },
];

const comparisonCompanions: Record<string, string> = {
  NY_GDP_PCAP_CD: "NY_GDP_PCAP_PP_CD",
  NY_GDP_PCAP_PP_CD: "NY_GDP_PCAP_CD",
  NY_GDP_PCAP_KD: "NY_GDP_PCAP_PP_KD",
  NY_GDP_PCAP_PP_KD: "NY_GDP_PCAP_KD",
  NY_GNP_PCAP_CD: "NY_GDP_PCAP_CD",
  NY_GNP_PCAP_PP_CD: "NY_GDP_PCAP_PP_CD",
};

export function matchingWorldBankSeries(query: string) {
  return snapshot.items.filter((series) => `${series.title} ${series.description} بانک جهانی ${groups.find((group) => group.id === series.group)?.title ?? ""}`.toLocaleLowerCase().includes(query));
}

export default function WorldBankMacro({ query, selectedId, onSelectedChange }: { query: string; selectedId?: string; onSelectedChange?: (id: string) => void }) {
  const [localSelected, setLocalSelected] = useState(snapshot.items[0].id);
  const matches = matchingWorldBankSeries(query);
  const selected = selectedId ?? localSelected;
  const item = matches.find((series) => series.id === selected) ?? matches[0];
  if (!item) return null;
  const points = item.points.map((point) => ({
    date: `${point.year}-01-01`,
    value: point.value,
    retrievedAt: snapshot.retrieved_at,
  }));
  const last = item.points.at(-1)!;
  const evidence = worldBankSeriesEvidence(item);
  const seriesKind = worldBankSeriesKind(item.group);
  const sourceCode = item.id.replaceAll("_", ".");
  const companion = comparisonCompanions[item.id] ? snapshot.items.find((series) => series.id === comparisonCompanions[item.id]) : undefined;
  const comparison = companion ? normalizedWorldBankComparison(item.points, companion.points) : null;
  const normalizedPoints = comparison?.left.map((point) => ({ ...point, retrievedAt: snapshot.retrieved_at })) ?? [];
  const normalizedCompanion = comparison?.right.map((point) => ({ ...point, retrievedAt: snapshot.retrieved_at })) ?? [];
  return <section className="panel catalog-section" aria-label="داده‌های سالانه اقتصاد ایران">
    <div className="catalog-group-head"><div className="catalog-domain-copy"><h2>رشد، درآمد، کار و تجارت · داده‌های سالانه</h2><p>بانک جهانی، پایگاه WDI؛ داده‌های بازار کار برآورد مدل‌شدهٔ سازمان بین‌المللی کار هستند و سری‌های PPP برای مقایسهٔ قدرت خرید به‌کار می‌روند، نه نرخ ارز بازار.</p></div><span className="badge">سالانه</span></div>
    <p>این سری‌ها مسیر جایگزین رسمی بین‌المللی‌اند. تاریخ آخرین سال مشاهده به معنی تاریخ انتشار نیست؛ ارقام می‌توانند بازنگری یا برآورد شده باشند. رقم سال، برچسب دوره در منبع است و موقعیت آن روی نمودار تاریخ دقیق انتشار یا پایان دوره نیست.</p>
    {groups.filter((group) => matches.some((series) => series.group === group.id)).map((group) => <div className="catalog-subgroup" key={group.id}><h3>{group.title}</h3>{matches.filter((series) => series.group === group.id).map((series) => <button type="button" className="catalog-row" key={series.id} onClick={() => { setLocalSelected(series.id); onSelectedChange?.(series.id); }} aria-pressed={item.id === series.id}><span className="catalog-dot" /><span className="catalog-name"><strong>{series.title}</strong><small>{series.description}</small></span><span className="badge">{series.points.at(-1)?.year}</span></button>)}</div>)}
    <div className="panel-header"><div><h3>{item.title}</h3><p>{item.description}</p></div><span className="badge">{formatNumber(last.value, 2)} {item.unit} · {last.year}</span></div>
    <div className="macro-series-evidence" aria-label="شناسنامهٔ پوشش سری"><div><span>پوشش دوره</span><strong>{evidence.firstYear}–{evidence.lastYear}</strong><small>{formatNumber(evidence.observations)} مشاهدهٔ سالانه</small></div><div><span>نوع داده</span><strong>{seriesKind}</strong><small>{item.group === "labor" ? "معادل مستقیم گزارش مرکز آمار نیست" : "تعریف شاخص در WDI نگه داشته شده است"}</small></div><div><span>کامل بودن پوشش</span><strong>{evidence.coverageLabel}</strong><small>{evidence.missingYears.length ? `سال‌های بدون مشاهده: ${evidence.missingYears.join("، ")}` : "در بازهٔ ثبت‌شده سال جاافتاده‌ای دیده نشد"}</small></div><div><span>کدهای منبع</span><strong>{[last.source_status, last.source_confidence].filter(Boolean).join(" · ") || "ثبت نشده"}</strong><small>کدها عین پاسخ WDI هستند؛ تفسیر جداگانه لازم است.</small></div></div>
    <Chart points={points} name={item.title} unit={item.unit} annualPeriod showMarkers={points.length <= 60} precision={worldBankPrecision(item)} height={300} transformLabel="دورهٔ سالانه · WDI" effectiveSampleCount={points.length} />
    {comparison && companion && <div className="macro-series-context" aria-label="مقایسهٔ روند نرمال‌شده"><div className="panel-header"><div><span className="panel-kicker">مقایسهٔ روند · واحد مشترک</span><h3>{item.title} در برابر {companion.title}</h3><p>واحدهای خام متفاوت‌اند؛ هر دو سری در اولین سال مشترک به شاخص ۱۰۰ تبدیل شده‌اند تا مسیر تغییر قابل مقایسه باشد.</p></div><span className="badge">{formatNumber(comparison.years.length)} سال مشترک</span></div><Chart points={normalizedPoints} name={item.title} color={chartColors.primary} comparison={{ points: normalizedCompanion, name: companion.title, color: chartColors.secondary }} unit="شاخص پایه ۱۰۰" annualPeriod showMarkers={comparison.years.length <= 60} precision={1} axisPrecision={1} height={260} transformLabel="نرمال‌سازی به اولین سال مشترک = ۱۰۰" effectiveSampleCount={comparison.years.length} /></div>}
    <p>دریافت بسته: {new Date(snapshot.retrieved_at).toLocaleDateString("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran" })}؛ زمان انتشار هر مشاهده در این نسخه مشخص نیست. برای مقادیر حقیقی، سال پایهٔ ملی هنوز تأیید نشده و مقایسهٔ سطح با سری‌های دیگر نیازمند بررسی پایه است.</p>
    <div className="toolbar-right"><button type="button" className="outline-button" onClick={() => downloadCsv(item.id, [["source_year", "value", "unit", "source"], ...item.points.map((point) => [point.year, point.value, item.unit, snapshot.source])])}><Download size={15} /> دریافت CSV</button><a className="outline-button" href={`https://data.worldbank.org/indicator/${sourceCode}?locations=IR`} target="_blank" rel="noreferrer">صفحهٔ شاخص در بانک جهانی</a></div>
  </section>;
}

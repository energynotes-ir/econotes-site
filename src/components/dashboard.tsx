"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Activity, ArrowLeft, BarChart3, CircleHelp, Database, Download, GitCompareArrows, LayoutDashboard, Menu, RefreshCw, Search, Star, X } from "lucide-react";
import Chart from "./chart";
import MacroAnalysis, { type MacroAnalysisSubview } from "./macro-analysis";
import StockMarket from "./stock-market";
import BondMarket from "./bond-market";
import WorldBankMacro, { matchingWorldBankSeries } from "./world-bank-macro";
import RiskDesk from "./risk-desk";
import { EcoNotesMark } from "./econotes-logo";
import { catalogDomains, catalogSubgroupFor, change, downloadCsv, formatDate, formatNumber, frequencyLabel, groups, last, periodPoints, seriesCsvRows, type Series } from "@/lib/data";
import { returns, rollingAnomalies, rollingVariance } from "@/lib/analytics";
import { useSeries } from "@/lib/use-series";
import { staticDataMode } from "@/lib/api";
import { chartColors } from "@/lib/theme";
import styles from "./series-detail.module.css";
import { seriesFreshness } from "@/lib/phase0-trust";
import { chartObservationMode, shouldShowObservationMarkers } from "@/lib/chart-presentation";
import { appHash, parseAppHash, type AppRoute, type MarketSubview, type ResearchCaseId } from "@/lib/app-route";
import { withinVisibleDates } from "@/lib/date-range";

type View = "overview" | "series" | "analysis" | "catalog" | "method" | "markets";
const categories = [
  { id: "overview" as View, label: "نمای کلی", icon: LayoutDashboard },
  { id: "analysis" as View, label: "تحلیل کلان", icon: GitCompareArrows },
  { id: "markets" as View, label: "بازارها و ریسک", icon: BarChart3 },
  { id: "catalog" as View, label: "داده‌ها", icon: Database },
  { id: "method" as View, label: "روش‌شناسی", icon: CircleHelp },
];
const watchlistKey = "econotes.watchlist.v1";
const subscribeWatchlist = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener("econotes-watchlist", notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener("econotes-watchlist", notify); };
};
const readWatchlist = () => { try { return window.localStorage.getItem(watchlistKey) ?? "[]"; } catch { return "[]"; } };
const initialWatchlist = () => "[]";
const overviewSections = [
  { id: "currency", title: "ارز", description: "دلار آزاد با پروکسی USDT/تومان و حواله ETS", seriesIds: ["usd-free", "usd-official"] },
  { id: "inflation", title: "تورم و قیمت‌ها", description: "تورم ماهانه و نقطه‌به‌نقطه", seriesIds: ["cpi-mom-cbi", "cpi-yoy-cbi"] },
  { id: "money", title: "شرایط پولی", description: "نقدینگی کل؛ پایهٔ پولی در فهرست داده‌ها", seriesIds: ["liquidity"] },
  { id: "rates", title: "نرخ بهره و اوراق", description: "بازده تا سررسید اوراق خزانه", seriesIds: ["yield"] },
  { id: "assets", title: "بازار دارایی‌ها و کالاها", description: "شاخص کل و طلای داخلی", seriesIds: ["tedpix", "gold"], wide: true },
];
const overviewSparklineIds = new Set(["usd-free", "cpi-mom-cbi", "tedpix"]);

const marketNavigation: { id: MarketSubview; label: string }[] = [
  { id: "currency", label: "ارز" },
  { id: "indices", label: "بورس" },
  { id: "gold", label: "طلا" },
  { id: "bonds", label: "اوراق" },
  { id: "risk", label: "ریسک" },
];

const marketTitles: Record<MarketSubview, string> = {
  currency: "بازار ارز",
  indices: "شاخص‌های بورس",
  gold: "بازار طلا",
  bonds: "اوراق بدهی",
  risk: "دیدبان ریسک",
};

const macroSourceRegistry = [
  { name: "بانک مرکزی ایران", coverage: "تورم، نقدینگی، پایه پولی، ETS و عملیات بازار باز", frequency: "ماهانه و دوره‌ای", status: "فعال · بستهٔ داخلی", tone: "active" },
  { name: "World Bank WDI / ILOEST", coverage: "رشد، GDP سرانه، PPP، بازار کار و تجارت", frequency: "سالانه", status: "فعال · fallback بین‌المللی", tone: "fallback" },
  { name: "مرکز آمار ایران", coverage: "GDP و بازار کار با تعریف ملی", frequency: "تأیید نشده", status: "در انتظار endpoint پایدار", tone: "pending" },
  { name: "گمرک ایران", coverage: "تجارت کالایی و تفکیک نفتی/غیرنفتی", frequency: "تأیید نشده", status: "در انتظار endpoint پایدار", tone: "pending" },
] as const;

function previousObservationBasis(frequency: Series["frequency"]) {
  const label = { daily: "روزانه", weekly: "هفتگی", monthly: "ماهانه", quarterly: "فصلی" }[frequency];
  return `نسبت به مشاهدهٔ ${label} پیشین`;
}

function Delta({ item }: { item: Series }) {
  const isRate = item.unit.includes("درصد");
  const value = isRate ? last(item) - (item.points.at(-2)?.value ?? NaN) : change(item);
  return <span className={`trend ${value >= 0 ? "positive" : "negative"}`}>{value > 0 ? "+" : ""}{formatNumber(value, 2)}{isRate ? " واحد درصد" : "٪"}</span>;
}

function Card({ item, open, wide = false }: { item: Series; open: () => void; wide?: boolean }) {
  return <button className={`market-card ${wide ? "market-card-wide" : ""}`} onClick={open}>
    <div className="card-head"><span className="nav-dot" style={{ background: item.color }} /><span>{item.shortTitle}</span><span className="card-live">{frequencyLabel(item.frequency)}</span><ArrowLeft size={15} className="card-arrow" /></div>
    <div className="card-figure"><strong>{formatNumber(last(item), item.unit.includes("درصد") ? 2 : 0)}</strong><small>{item.unit}</small></div>
    <div className="card-bottom"><Delta item={item} /><span>{previousObservationBasis(item.frequency)}</span></div>
    <Chart points={item.points.slice(-70)} color={item.color} mini type={item.points.length < 8 ? "scatter" : "line"} height={wide ? 84 : 62} />
    <small className="card-observed">آخرین مقدار · {formatDate(item.points.at(-1)!.date)}</small>
  </button>;
}

type CatalogFreshnessStatus = "stale" | "delayed" | null;

function catalogFreshnessStatus(item: Series, checkedAt: number | null): CatalogFreshnessStatus {
  if (checkedAt === null) return null;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", dateStyle: "short" }).format(checkedAt);
  return seriesFreshness(item, today, checkedAt) as CatalogFreshnessStatus;
}

function catalogFreshnessLabel(status: CatalogFreshnessStatus) {
  return status === "delayed" ? "تأخیر انتشار" : status === "stale" ? "دادهٔ قدیمی" : null;
}

function FreshnessLabel({ item, checkedAt }: { item: Series; checkedAt: number | null }) {
  if (checkedAt === null) return null;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", dateStyle: "short" }).format(checkedAt);
  const status = seriesFreshness(item, today, checkedAt);
  if (!status) return null;
  return <span className="overview-metric-meta">{status === "delayed" ? "تأخیر انتشار" : "دادهٔ قدیمی"}</span>;
}

function OverviewSection({ title, description, items, open, checkedAt, wide = false }: { title: string; description: string; items: Series[]; open: (id: string) => void; checkedAt: number | null; wide?: boolean }) {
  if (!items.length) return null;
  return <section className={`panel overview-card ${wide ? "overview-card-wide" : ""}`} aria-label={title}>
    <div className="overview-card-heading"><div><h3>{title}</h3><p>{description}</p></div><span className="overview-card-count">{formatNumber(items.length)} شاخص</span></div>
    <div className="overview-metrics">{items.map((item) => <article className={`overview-metric${overviewSparklineIds.has(item.id) ? "" : " overview-metric-no-spark"}`} key={item.id}>
      <div className="overview-metric-head">
        <span className="overview-metric-name"><span className="nav-dot" style={{ background: item.color }} />{item.shortTitle}</span>
        <button className="overview-metric-open" onClick={() => open(item.id)} aria-label={`نمایش نمودار ${item.shortTitle}`} title="باز کردن پروندهٔ شاخص">
          <ArrowLeft size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="overview-metric-value-block">
        <span className="overview-metric-value">{formatNumber(last(item), item.unit.includes("درصد") ? 2 : 0)} <small>{item.unit}</small></span>
        <span className="overview-metric-delta"><Delta item={item} /> <small>{previousObservationBasis(item.frequency)}</small></span>
      </div>
      <div className="overview-metric-evidence">
        <span className="overview-metric-meta">{frequencyLabel(item.frequency)} · {formatDate(item.points.at(-1)!.date)}</span>
        <FreshnessLabel item={item} checkedAt={checkedAt} />
      </div>
      {overviewSparklineIds.has(item.id) && <div className="overview-sparkline" aria-hidden="true"><Chart points={item.points.slice(-50)} color={item.color} mini type={item.points.length < 8 ? "scatter" : "line"} height={58} /></div>}
    </article>)}</div>
  </section>;
}

function SeriesDetail({ item, series, open, openMethod, toggleFavorite, favorite, checkedAt, snapshotId, months, customFrom = "", customTo = "", onRangeChange, onCustomRangeChange }: { item: Series; series: Series[]; open: (id: string) => void; openMethod: () => void; toggleFavorite: () => void; favorite: boolean; checkedAt: number | null; snapshotId: string | null; months: 1 | 3 | 12 | null; customFrom?: string; customTo?: string; onRangeChange: (months: 1 | 3 | 12 | null) => void; onCustomRangeChange: (range: { from: string; to: string }) => void }) {
  const customRange = { from: customFrom, to: customTo };
  const customRangeInvalid = Boolean(customRange.from && customRange.to && customRange.from > customRange.to);
  const hasCustomRange = Boolean(customRange.from || customRange.to);
  const visible = customRangeInvalid
    ? []
    : hasCustomRange
      ? item.points.filter((point) => (!customRange.from || point.date >= customRange.from) && (!customRange.to || point.date <= customRange.to))
      : periodPoints(item.points, months);
  const observationMode = chartObservationMode(item);
  const heldLevel = observationMode === "held-level";
  const periodFlow = observationMode === "period-flow";
  const step = heldLevel && visible.length >= 8;
  const showMarkers = shouldShowObservationMarkers(item.frequency, visible.length);
  const chartType = visible.length < 8 ? "scatter" : periodFlow ? "bar" : "line";
  const rate = item.unit.includes("درصد");
  const varianceTitle = rate ? "واریانس تغییر نرخ" : "واریانس بازده درصدی";
  const secondVarianceTitle = rate ? "واریانس شتاب تغییر نرخ" : "واریانس تغییر بازده";
  const varianceTransform = rate ? "واریانس تغییر نرخ" : "واریانس بازدهٔ لگاریتمی";
  const secondVarianceTransform = rate ? "واریانس تغییرات تغییر نرخ" : "واریانس تغییر بازدهٔ لگاریتمی";
  const changes = rate ? item.points.slice(1).map((p, i) => ({ date: p.date, value: p.value - item.points[i].value })) : returns(item.points);
  const visibleChanges = withinVisibleDates(changes, visible);
  const acceleration = changes.slice(1).map((p, i) => ({ date: p.date, value: p.value - changes[i].value }));
  const window = item.frequency === "daily" ? 30 : item.frequency === "weekly" ? 13 : item.frequency === "monthly" ? 6 : 4;
  const anomalyWindow = item.frequency === "daily" ? 30 : item.frequency === "weekly" ? 13 : item.frequency === "monthly" ? 6 : 5;
  const levelAnomalies = withinVisibleDates(rollingAnomalies(rate ? changes : returns(item.points), anomalyWindow, 3), visible);
  const variances = [rollingVariance(changes, window), rollingVariance(acceleration, window)].map((points) => withinVisibleDates(points, visible));
  const synchronizedDates = [...new Set([...visible, ...visibleChanges, ...variances.flat()].map((point) => point.date))].sort();
  const syncGroup = `series-detail-${item.id}`;
  const relatives = series.filter((s) => s.id !== item.id && (s.parent === item.id || (item.parent && s.parent === item.parent) ||
    (item.group === "money" && s.group === "money" && (item.id.startsWith("base-") ? s.id.startsWith("base-") : item.id.startsWith("omo-") ? s.id.startsWith("omo-") : !s.id.startsWith("base-") && !s.id.startsWith("omo-"))) ||
    (item.group === "currency" && s.group === "currency") || (item.group === "metals" && s.group === "metals") || (item.group === "prices" && s.group === "prices")));
  const exportSeries = () => {
    const selectedRange = hasCustomRange
      ? `${customRange.from || "ابتدا"} تا ${customRange.to || "انتها"}`
      : months === null
        ? "تمام دوره"
        : `${months} ماه اخیر`;
    downloadCsv(item.id, seriesCsvRows(item, visible, selectedRange, snapshotId));
  };
  return <section><div className="detail-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{groups[item.group]}</div><h1>{item.title}</h1><p>{item.description}</p></div><div className="detail-value"><span>آخرین مقدار · {formatDate(item.points.at(-1)!.date)}</span><strong>{formatNumber(last(item), item.unit.includes("درصد") ? 2 : 1)}</strong><div><small>{item.unit}</small><Delta item={item} /></div></div></div>
    <div className="detail-toolbar"><div className="toolbar-right"><button className={`outline-button ${favorite ? "favorite-active" : ""}`} onClick={toggleFavorite}><Star size={15} fill={favorite ? "currentColor" : "none"} />{favorite ? "در دیدبان من" : "افزودن به دیدبان"}</button><button className={`outline-button ${styles.exportButton}`} onClick={exportSeries} disabled={!visible.length} title={!visible.length ? "داده‌ای در بازهٔ انتخاب‌شده وجود ندارد" : undefined}><Download size={15} /> دریافت CSV</button></div><div className="detail-period-control" role="group" aria-label="بازهٔ تحلیلی"><span>بازهٔ تحلیل</span><div className="period-tabs">{([1, 3, 12, null] as const).map((n) => { const label = n === null ? "تمام دوره" : n === 12 ? "۱ سال" : n === 3 ? "۳ ماه" : "۱ ماه"; return <button key={String(n)} type="button" className={!hasCustomRange && months === n ? "selected" : ""} aria-pressed={!hasCustomRange && months === n} onClick={() => onRangeChange(n)}>{label}</button>; })}</div><details className="detail-period-custom"><summary>بازهٔ دلخواه</summary><div className="detail-period-custom-form"><label>از<input type="date" aria-label="تاریخ شروع بازهٔ دلخواه" value={customRange.from} max={customRange.to || undefined} onChange={(event) => onCustomRangeChange({ from: event.target.value, to: customRange.to })} /></label><label>تا<input type="date" aria-label="تاریخ پایان بازهٔ دلخواه" value={customRange.to} min={customRange.from || undefined} onChange={(event) => onCustomRangeChange({ from: customRange.from, to: event.target.value })} /></label><button type="button" className="text-action" onClick={() => onCustomRangeChange({ from: "", to: "" })}>پاک کردن</button></div></details>{customRangeInvalid && <span className="detail-period-custom-error" role="alert">تاریخ شروع نباید بعد از تاریخ پایان باشد.</span>}</div></div>
    <div className={styles.detailWorkspace}>
      <div className={styles.chartStack}>
        <article className="panel chart-main">
          <div className="panel-header">
            <div><span className="panel-kicker">{periodFlow ? "مقدار هر گزارش" : "روند تاریخی"}</span><h3>{item.shortTitle}</h3><span className={styles.chartMeta}>منبع {item.source} · آخرین مشاهده {formatDate(item.points.at(-1)!.date)} · {formatNumber(item.points.length)} مشاهده</span></div>
            <span className="badge badge-accent">{frequencyLabel(item.frequency)}</span>
          </div>
          <Chart
            points={visible}
            name={item.shortTitle}
            color={item.color}
            step={step}
            showMarkers={showMarkers}
            type={chartType}
            referenceLine={periodFlow ? 0 : undefined}
            referenceLabel={periodFlow ? "صفر" : undefined}
            height={340}
            unit={item.unit}
            sharedDates={synchronizedDates}
            syncGroup={syncGroup}
            anomalies={levelAnomalies}
          />
          <div className={styles.chartHint}>نشانگر عمودی را روی یک تاریخ نگه دارید تا همان تاریخ در نمودارهای پایین دنبال شود. برای بزرگ‌نمایی از دکمه‌های نمودار یا Ctrl + اسکرول و برای جابه‌جایی از کشیدن نمودار استفاده کنید.</div>
        </article>

        <section className={styles.analyticsStack} aria-label="نمودارهای محاسباتی همگام">
          <div className={styles.analyticsHeading}>
            <div><h3>تغییرات و پراکندگی</h3><p>تاریخ و نشانگر این نمودارها با روند اصلی همگام است.</p></div>
            <span className="badge">همگام</span>
          </div>
          <article className={`panel ${styles.analysisChart}`}>
            <div className="panel-header">
              <div><span className="panel-kicker">تغییر بین دو مشاهده</span><h3>{rate ? "تغییر نرخ" : "بازده لگاریتمی"}</h3></div>
              <span className="badge">{frequencyLabel(item.frequency)}</span>
            </div>
            <Chart
              points={visibleChanges}
              name={rate ? "تغییر نرخ" : "بازده لگاریتمی"}
              color={chartColors.secondary}
              type="bar"
              referenceLine={0}
              height={230}
              unit={rate ? "واحد درصد" : "درصد"}
              sharedDates={synchronizedDates}
              syncGroup={syncGroup}
              showToolbar={false}
              precision={2}
              transformLabel={rate ? "تفاضل نرخ با مشاهدهٔ پیشین" : "بازده لگاریتمی نسبت به مشاهدهٔ پیشین"}
              effectiveSampleCount={visibleChanges.filter((point) => Number.isFinite(point.value)).length}
            />
            <p>{rate ? "تفاضل نرخ و مشاهدهٔ پیشین در واحد درصد." : "۱۰۰ برابر لگاریتم نسبت مقدار به مشاهدهٔ پیشین؛ برای مقادیر غیرمثبت محاسبه نمی‌شود."} فاصلهٔ زمانی بین مشاهده‌ها ممکن است یکسان نباشد.</p>
          </article>
          {variances.map((points, index) => <article className={`panel ${styles.analysisChart}`} key={index}>
            <div className="panel-header">
              <div><span className="panel-kicker">{index ? "شتاب تغییرات" : "پراکندگی تغییرات"}</span><h3>{index ? secondVarianceTitle : varianceTitle}</h3></div>
              <span className="badge">پنجره {formatNumber(window)} مشاهده</span>
            </div>
            <Chart
              points={points}
              name={index ? secondVarianceTitle : rate ? varianceTitle : "واریانس بازده"}
              color={index ? chartColors.accent : chartColors.secondary}
              referenceLine={0}
              height={230}
              unit={rate ? "واحد درصد²" : "درصد²"}
              sharedDates={synchronizedDates}
              syncGroup={syncGroup}
              showToolbar={false}
              precision={4}
              axisPrecision={4}
              transformLabel={index ? secondVarianceTransform : varianceTransform}
              effectiveSampleCount={points.filter((point) => Number.isFinite(point.value)).length}
              sampleWindow={window}
            />
            <p>واریانس نمونه‌ای با پنجرهٔ کامل؛ {index ? rate ? "بر پایهٔ تغییرات تغییر نرخ در واحد درصد" : "بر پایهٔ تغییر بازدهٔ لگاریتمی درصدی" : rate ? "بر پایهٔ تغییر نرخ در واحد درصد" : "بر پایهٔ بازدهٔ لگاریتمی درصدی"}. هر نقطه پس از تکمیل پنجرهٔ محاسباتی نمایش داده می‌شود. {points.some((p) => Number.isFinite(p.value)) ? "" : "برای این بازه هنوز مشاهدهٔ کافی نداریم."}</p>
          </article>)}
        </section>
      </div>

      <aside className={`panel insight-panel ${styles.metadataPanel}`}>
        <div className="panel-header"><h3>مشخصات شاخص</h3><Database size={18} /></div>
        <button type="button" className="text-action detail-method-link" onClick={openMethod}>تعریف، روش محاسبه و محدودیت‌ها <ArrowLeft size={14} aria-hidden="true" /></button>
        <FreshnessLabel item={item} checkedAt={checkedAt} />
        <div className="fact-row"><span>منبع</span><strong>{item.source}</strong></div>
        <div className="fact-row"><span>واحد / تواتر</span><strong>{item.unit} · {frequencyLabel(item.frequency)}</strong></div>
        <div className="fact-row"><span>شروع تاریخچه</span><strong>{formatDate(item.points[0].date)}</strong></div>
        <div className="fact-row"><span>تعداد مشاهدات</span><strong>{formatNumber(item.points.length)}</strong></div>
        {([["انتشار آخرین مشاهده", item.points.at(-1)?.sourcePublishedAt], ["دریافت آخرین مشاهده", item.points.at(-1)?.retrievedAt], ["آخرین بررسی سری", item.lastCheckedAt]] as const).map(([label, stamp]) => <div className="fact-row" key={label}><span>{label}</span><strong>{stamp && Number.isFinite(Date.parse(stamp)) ? (stamp.length === 10 ? formatDate(stamp) : new Date(stamp).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })) : "ثبت نشده"}</strong></div>)}
        <div className="insight-callout"><p>{periodFlow
          ? "این سری حجم عملیات ثبت‌شده در هر دوره را نشان می‌دهد؛ هر ستون یک گزارش هفتگی مستقل است و مقیاس از صفر آغاز می‌شود."
          : heldLevel
          ? step
            ? "این شاخص سطحی در پایان دوره مشاهده می‌شود؛ پله‌ها آخرین مقدار ثبت‌شده را تا مشاهدهٔ بعدی نگه می‌دارند."
            : "این شاخص در پایان دوره اندازه‌گیری می‌شود؛ در این بازهٔ کوتاه، هر مشاهده به‌صورت نقطهٔ مستقل نمایش داده شده است."
          : item.frequency === "daily"
            ? "هر مقدار به تاریخ مشاهدهٔ خودش تعلق دارد؛ خط تغییرات را میان مشاهدات ثبت‌شده وصل می‌کند."
            : "مقدار این سری مربوط به همان دورهٔ گزارش‌شده است؛ نقطه‌ها مشاهدات دوره‌ای را نشان می‌دهند و خط فقط برای خواندن روند به آن‌ها وصل شده است."}</p></div>
      </aside>
    </div>
    {relatives.length > 0 && <div className="panel related-panel"><div className="panel-header"><h3>{item.group === "money" ? "اجزا و عوامل مرتبط" : "سری‌های مرتبط"}</h3><span className="badge">{formatNumber(relatives.length)} سری</span></div><div className="related-grid">{relatives.map((s) => <button key={s.id} onClick={() => open(s.id)}><span>{s.shortTitle}</span><strong>{formatNumber(last(s), s.unit.includes("درصد") ? 2 : 0)}</strong><small>{s.unit} · {formatDate(s.points.at(-1)!.date)}</small></button>)}</div></div>}
  </section>;
}

function Method({ series }: { series: Series[] }) {
  return <><div className="page-intro compact"><div><div className="eyebrow"><span className="eyebrow-line" /> روش‌شناسی</div><h1>تعریف شاخص‌ها و داده‌ها</h1><p>تعریف، منبع و روش محاسبهٔ هر شاخص را بخوانید.</p></div></div><div className="method-grid"><article className="panel method-card"><Database size={24} /><h3>تعریف و منبع شاخص‌ها</h3><p>سری دلار آزاد از قیمت پایانی USDT/TMN در والکس می‌آید. نرخ خرید و فروش حوالهٔ دلار از ETS است. قیمت طلای داخلی و اونس جهانی را از آرشیو TGJU می‌گیریم؛ اونس در این داشبورد قیمت spot است، نه نرخ تثبیت لندن. شاخص کل و هم‌وزن هم از TSETMC هستند.</p></article><article className="panel method-card"><Activity size={24} /><h3>روش محاسبه</h3><p>همبستگی از بازده‌های هم‌زمان به‌دست می‌آید. نوسان با انحراف معیار نمونه‌ای سنجیده می‌شود و افت را از بالاترین مقدار پیشین حساب می‌کنیم. VaR و ES بر پایهٔ بخش پایینی بازده‌های تاریخی‌اند. سناریوی ارز رابطهٔ یک‌دوره‌ای گذشته را توصیف می‌کند.</p></article><article className="panel method-card"><CircleHelp size={24} /><h3>محدودیت داده‌ها</h3><p>تاریخچهٔ روزانهٔ ETS هنوز پیوسته نیست و فقط تاریخ‌های تأییدشده را دارد. آخرین مشاهدهٔ ثبت‌شدهٔ سطح CPI ممکن است قدیمی باشد؛ سری دلار حقیقی نیز به پوشش CPI محدود است. قدیمی بودن داده به‌تنهایی تأخیر انتشار را ثابت نمی‌کند. آرشیو اخزا ممکن است بعضی اوراق سررسیدشده را نداشته باشد.</p></article></div><section className="panel source-registry" aria-labelledby="source-registry-heading"><div className="panel-header"><div><span className="panel-kicker">دسترسی و provenance</span><h2 id="source-registry-heading">وضعیت منابع کلان</h2><p>منبع فعال، fallback و منبع در انتظار endpoint پایدار از هم جدا شده‌اند تا دادهٔ سالانه با دادهٔ داخلی اشتباه نشود.</p></div><span className="badge">{formatNumber(macroSourceRegistry.length)} منبع</span></div><div className="source-registry-list">{macroSourceRegistry.map((source) => <div className="source-registry-row" key={source.name}><span className={`source-registry-dot source-registry-dot-${source.tone}`} aria-hidden="true" /><div><strong>{source.name}</strong><small>{source.coverage}</small></div><span>{source.frequency}</span><b className={`source-registry-status source-registry-status-${source.tone}`}>{source.status}</b></div>)}</div></section>
    <div className="panel risk-table-panel"><div className="panel-header"><div><span className="panel-kicker">دوره، تعداد داده و منبع</span><h3>مشخصات شاخص‌ها</h3></div><span className="badge">{formatNumber(series.length)} شاخص</span></div><div className="table-scroll"><table className="risk-table coverage-table"><thead><tr><th>شاخص</th><th>تواتر</th><th>تعداد داده</th><th>شروع</th><th>آخرین مقدار</th><th>منبع</th></tr></thead><tbody>{series.map((s) => <tr key={s.id}><th scope="row">{s.shortTitle}</th><td>{frequencyLabel(s.frequency)}</td><td>{formatNumber(s.points.length)}</td><td>{formatDate(s.points[0].date)}</td><td>{formatDate(s.points.at(-1)!.date)}</td><td>{s.source}</td></tr>)}</tbody></table></div></div><div className="panel method-strip"><strong>برآورد بازده اخزا:</strong> [(ارزش اسمی ÷ قیمت معامله)^(۳۶۵ ÷ روز تا سررسید) − ۱] × ۱۰۰. این برآورد با YTM اعلام‌شدهٔ فرابورس یکی نیست.</div></>;
}

export default function Dashboard() {
  const { series, loading, error, missing, refresh, snapshotAt, snapshotId, checkedAt } = useSeries();
  const [route, setRoute] = useState<AppRoute>({ view: "overview" });
  const [historyRevision, setHistoryRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const savedFavorites = useSyncExternalStore(subscribeWatchlist, readWatchlist, initialWatchlist);
  const favorites: string[] = (() => { try { const data: unknown = JSON.parse(savedFavorites); return Array.isArray(data) ? data.filter((item): item is string => typeof item === "string") : []; } catch { return []; } })();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const view = route.view as View;
  const marketSubview = route.marketSubview ?? "indices";
  const selectedId = route.seriesId ?? "tedpix";
  useEffect(() => {
    const syncRoute = () => {
      setRoute(parseAppHash(window.location.hash));
      setHistoryRevision((revision) => revision + 1);
      setOnlyFavorites(false);
    };
    syncRoute();
    window.addEventListener("hashchange", syncRoute);
    window.addEventListener("popstate", syncRoute);
    return () => {
      window.removeEventListener("hashchange", syncRoute);
      window.removeEventListener("popstate", syncRoute);
    };
  }, []);
  const navigate = (next: AppRoute, replace = false, resetScroll = true) => {
    const hash = appHash(next);
    const changed = window.location.hash !== hash;
    if (changed) {
      if (replace) window.history.replaceState(null, "", hash);
      else window.history.pushState(null, "", hash);
    }
    setRoute(next);
    setMobileOpen(false);
    if (resetScroll) window.scrollTo(0, 0);
  };
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    try { localStorage.setItem(watchlistKey, JSON.stringify(next)); window.dispatchEvent(new Event("econotes-watchlist")); setStorageMessage(""); }
    catch { setStorageMessage("دیدبان برای این جلسه تغییر کرد؛ مرورگر ذخیره‌سازی دائمی را اجازه نداد."); }
  }
  const selectView = (next: View) => {
    setOnlyFavorites(false);
    navigate(next === "markets" ? { view: next, marketSubview } : { view: next });
  };
  const openAnalysis = (subview: MacroAnalysisSubview) => {
    navigate(subview === "cases"
      ? { view: "analysis" }
      : { view: "analysis", analysisTool: subview, analysisContext: route.analysisContext });
  };
  const openMarket = (subview: MarketSubview) => navigate({ view: "markets", marketSubview: subview });
  const openWatchlist = () => { setOnlyFavorites(true); navigate({ view: "overview" }); };
  const open = (id: string) => navigate({ view: "series", seriesId: id, range: route.view === "series" ? route.range : 12 });
  const current = series.find((item) => item.id === selectedId);
  const favoriteSeries = favorites.map((id) => series.find((s) => s.id === id)).filter((s): s is Series => Boolean(s));
  const featured = onlyFavorites ? favoriteSeries : [];
  const query = search.trim().toLocaleLowerCase();
  const worldBankMatches = matchingWorldBankSeries(query).length;
  const filtered = series.filter((s) => {
    const domain = catalogDomains.find((item) => item.groups.includes(s.group));
    return `${s.title} ${s.shortTitle} ${s.source} ${groups[s.group]} ${domain?.title ?? ""} ${catalogSubgroupFor(s)}`
      .toLocaleLowerCase().includes(query);
  });
  const catalogView = catalogDomains.map((domain) => {
    const items = filtered.filter((s) => domain.groups.includes(s.group));
    const subgroupNames = [...new Set(items.map(catalogSubgroupFor))];
    return { ...domain, count: items.length, subgroups: subgroupNames.map((name) => ({ name, items: items.filter((s) => catalogSubgroupFor(s) === name) })) };
  }).filter((domain) => domain.count > 0);
  const catalogStatuses = filtered.map((item) => catalogFreshnessStatus(item, checkedAt)).filter((status): status is Exclude<CatalogFreshnessStatus, null> => Boolean(status));
  const catalogStaleCount = catalogStatuses.filter((status) => status === "stale").length;
  const catalogDelayedCount = catalogStatuses.filter((status) => status === "delayed").length;
  const heading = view === "series" ? current?.shortTitle ?? "شاخص" : view === "markets" ? marketTitles[marketSubview] : categories.find((c) => c.id === view)?.label;
  const selectedCase = (caseId: ResearchCaseId) => navigate({ view: "analysis", caseId, range: caseId === "liquidity-cpi" ? null : 12 });
  const setCaseRange = (range: 1 | 3 | 12 | null) => {
    if (route.view === "analysis" && route.caseId) navigate({ ...route, range }, false, false);
  };
  const setSeriesRange = (range: 1 | 3 | 12 | null) => {
    if (route.view === "series" && route.seriesId) navigate({ ...route, range, from: undefined, to: undefined }, false, false);
  };
  const setSeriesCustomRange = (customRange: { from: string; to: string }) => {
    if (route.view === "series" && route.seriesId) navigate({ ...route, from: customRange.from || undefined, to: customRange.to || undefined }, false, false);
  };
  return <div className="app-shell"><a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}><div className="brand"><div className="brand-mark"><EcoNotesMark /></div><div><strong>اکونوتس</strong><span>ECONOTES · MACRO &amp; MARKETS</span></div><button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="بستن منو"><X size={20} /></button></div><div className="side-caption">بازار ایران</div><nav aria-label="ناوبری اصلی">{categories.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${view === id ? "active" : ""}`} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}><Icon size={18} /><span>{label}</span></button>)}</nav><div className="side-caption side-caption-spaced">دیدبان من</div><nav aria-label="دیدبان من"><button className={`nav-item nav-data ${view === "overview" && onlyFavorites ? "active" : ""}`} aria-current={view === "overview" && onlyFavorites ? "page" : undefined} onClick={openWatchlist}><Star size={16} /><span>همهٔ شاخص‌های من</span></button>{favoriteSeries.slice(0, 4).map((s) => <button key={s.id} className={`nav-item nav-data ${view === "series" && selectedId === s.id ? "active" : ""}`} onClick={() => open(s.id)}><span className="nav-dot" style={{ background: s.color }} /><span>{s.shortTitle}</span></button>)}{favoriteSeries.length > 4 && <button className="nav-item nav-data" onClick={openWatchlist}><span>و {formatNumber(favoriteSeries.length - 4)} شاخص دیگر</span></button>}{!favoriteSeries.length && <p className="watchlist-empty">برای افزودن، یک شاخص را باز کنید.</p>}</nav><div className="sidebar-bottom"><span className={`status-pulse ${error ? "status-error" : missing.length ? "status-warning" : ""}`} /><div><strong>{loading ? "در حال دریافت داده‌ها" : error ? "داده‌ها بارگذاری نشدند" : missing.length ? "بعضی شاخص‌ها در دسترس نیستند" : "داده‌ها در دسترس‌اند"}</strong><span>{error ? "برای بارگیری دوباره، دکمهٔ بالای صفحه را بزنید" : missing.length ? "ممکن است بعضی بخش‌ها کامل نباشند" : "تاریخ هر مقدار کنار آن آمده است"}</span></div></div></aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="بستن منو" onClick={() => setMobileOpen(false)} />}
    <main id="main-content" className="main-area" tabIndex={-1}><header className="topbar"><div className="topbar-start"><button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="باز کردن منو" aria-expanded={mobileOpen}><Menu size={21} /></button><span className="breadcrumb">بازار ایران</span><span className="breadcrumb-separator">/</span><strong>{heading}</strong></div><div className="topbar-end">{staticDataMode && snapshotAt && <span className="snapshot-status" title="تاریخ ساخت بستهٔ داده؛ آخرین مقدار هر شاخص روی همان کارت آمده است.">نسخه داده · {formatDate(snapshotAt.slice(0, 10))}</span>}<button className={`icon-button refresh-control${loading ? " is-loading" : ""}`} aria-busy={loading} onClick={refresh} aria-label="دریافت دوباره داده‌ها" title="بارگذاری دوباره"><RefreshCw size={17} /></button></div></header>
    <div className="page-content">
      {error && <div className="data-alert" role="alert"><span>{error}</span><button className="outline-button" onClick={refresh}>تلاش دوباره</button></div>}
      {missing.length > 0 && <div className="data-alert" role="status">{formatNumber(missing.length)} شاخص بارگذاری نشد: {missing.join("، ")}. بخش‌های دیگر با داده‌های موجود نمایش داده می‌شوند.</div>}
      {storageMessage && <div className="data-alert" role="status">{storageMessage}</div>}
      {loading && !series.length ? <div className="loading-state" role="status"><div className="eyebrow">در حال دریافت داده‌ها…</div><div className="skeleton-title" /><div className="market-grid">{Array.from({ length: 8 }, (_, i) => <div className="skeleton-card" key={i} />)}</div></div> : !series.length ? <div className="panel empty-state"><Database size={32} /><h1>داده‌ای برای نمایش نیست</h1><p>داده‌ها دریافت نشدند. اتصال را بررسی کنید و دوباره تلاش کنید.</p><button className="outline-button" onClick={refresh}>دریافت دوباره</button></div> : <>
      {view === "overview" && <><div className="page-intro overview-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> اقتصاد کلان و بازارهای ایران</div><h1>نمای کلی</h1><p>آخرین مقادیر شاخص‌های اقتصاد و بازار را ببینید و برای بررسی روند، شاخص موردنظر را باز کنید.</p><div className="intro-actions"><button className="primary-button" onClick={() => selectView("catalog")}>پیدا کردن شاخص <ArrowLeft size={16} /></button><button className="text-action" onClick={() => openAnalysis("cases")}>تحلیل‌های آماده <ArrowLeft size={16} /></button></div></div></div>
        <div className="section-title"><div><h2>{onlyFavorites ? "دیدبان من" : "پایش اقتصاد کلان"}</h2><span className="section-sub">{onlyFavorites ? "شاخص‌هایی که برای پیگیری ذخیره کرده‌اید." : "آخرین مقدار و روند هر شاخص را یک‌جا ببینید."}</span></div><div className="period-tabs" role="group" aria-label="نمای کلی"><button type="button" className={!onlyFavorites ? "selected" : ""} aria-pressed={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>نمای کلان</button><button type="button" className={onlyFavorites ? "selected" : ""} aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(true)}><Star size={12} /> دیدبان من</button></div></div>
        {onlyFavorites ? <><div className="market-grid">{featured.map((s) => <Card key={s.id} item={s} open={() => open(s.id)} />)}</div>{!featured.length && <div className="panel empty-state"><Star size={25} /><p>هنوز شاخصی در دیدبان نیست. برای افزودن، یک شاخص را باز کنید و «افزودن به دیدبان» را انتخاب کنید.</p><button className="outline-button" onClick={() => selectView("catalog")}>پیدا کردن شاخص</button></div>}</> : <div className="overview-grid">{overviewSections.map((section) => <OverviewSection key={section.id} title={section.title} description={section.description} wide={section.wide} checkedAt={checkedAt} items={section.seriesIds.map((id) => series.find((item) => item.id === id)).filter((item): item is Series => Boolean(item))} open={open} />)}</div>}
      </>}
      {view === "series" && current && <SeriesDetail key={current.id} item={current} series={series} open={open} openMethod={() => selectView("method")} checkedAt={checkedAt} snapshotId={snapshotId} months={route.range === undefined ? 12 : route.range} customFrom={route.from} customTo={route.to} onRangeChange={setSeriesRange} onCustomRangeChange={setSeriesCustomRange} toggleFavorite={() => toggleFavorite(current.id)} favorite={favorites.includes(current.id)} />}
      {view === "series" && !current && <div className="panel empty-state" role="status"><Database size={30} /><h1>سری پیدا نشد</h1><p>شناسهٔ «{selectedId}» در بستهٔ دادهٔ فعلی وجود ندارد.</p><button className="outline-button" onClick={() => selectView("catalog")}>رفتن به فهرست داده‌ها</button></div>}
      {view === "markets" && <>
        <div className="market-switcher" role="group" aria-label="بخش‌های بازارها و ریسک">
          {marketNavigation.map(({ id, label }) => <button key={id} type="button" aria-pressed={marketSubview === id} className={marketSubview === id ? "selected" : ""} onClick={() => openMarket(id)}>{label}</button>)}
        </div>
        {(marketSubview === "currency" || marketSubview === "gold") && (() => {
          const group = marketSubview === "currency" ? "currency" : "metals";
          const items = series.filter((item) => item.group === group);
          return <section aria-label={marketTitles[marketSubview]}>
            <div className="page-intro compact"><div><div className="eyebrow"><span className="eyebrow-line" /> بازارها و ریسک</div><h1>{marketTitles[marketSubview]}</h1><p>{marketSubview === "currency" ? "سری‌های ارز با منبع و تواتر مشاهدهٔ هر شاخص؛ برای جزئیات و تاریخچه، یک نمودار را باز کنید." : "سری‌های طلای داخلی و جهانی با منبع و تواتر مشاهده؛ برای جزئیات و تاریخچه، یک نمودار را باز کنید."}</p></div></div>
            {items.length ? <div className="market-grid">{items.map((item) => <Card key={item.id} item={item} open={() => open(item.id)} />)}</div> : <div className="panel empty-state" role="status"><Database size={28} /><h2>داده‌ای در این بخش نیست</h2><p>در بستهٔ فعلی سری {marketTitles[marketSubview]} موجود نیست.</p><button className="outline-button" onClick={() => selectView("catalog")}>بررسی فهرست داده‌ها</button></div>}
          </section>;
        })()}
        {marketSubview === "indices" && <StockMarket series={series} />}
        {marketSubview === "bonds" && <BondMarket />}
        {marketSubview === "risk" && <RiskDesk series={series} />}
      </>}
      {view === "analysis" && <MacroAnalysis
        key={historyRevision}
        series={series}
        initialSubview={route.analysisTool ?? "cases"}
        caseId={route.caseId}
        range={route.range}
        analysisContext={route.analysisContext}
        snapshotAt={snapshotAt}
        snapshotId={snapshotId}
        onOpenCase={(id) => id ? selectedCase(id) : openAnalysis("cases")}
        onRangeChange={setCaseRange}
        onOpenSeries={open}
        onToolChange={(subview) => {
          if (subview === "cases") openAnalysis("cases");
          else openAnalysis(subview);
        }}
        onContextChange={(analysisContext) => {
          if (route.view !== "analysis" || !route.analysisTool) return;
          const next = { ...route, analysisContext };
          if (appHash(next) !== appHash(route)) navigate(next, true, false);
        }}
      />}
      {view === "catalog" && <><div className="page-intro compact"><div><div className="eyebrow"><span className="eyebrow-line" /> داده‌ها</div><h1>شاخص‌ها و متغیرها</h1><p>شاخص‌ها را بر پایهٔ موضوع پیدا کنید. برای دیدن نمودار و دریافت CSV، یک شاخص را باز کنید.</p></div></div><div className="catalog-toolbar"><div className="search-box"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جست‌وجوی شاخص، موضوع یا منبع…" aria-label="جست‌وجوی شاخص" /></div><span>{formatNumber(filtered.length + worldBankMatches)} شاخص</span></div><section className="panel catalog-evidence" aria-label="قرارداد پوشش و کیفیت داده"><div className="catalog-evidence-head"><div><span className="panel-kicker">قرارداد پوشش داده</span><h2>هر شاخص با تاریخ، منبع و بسامد خودش</h2><p>این خلاصه کمک می‌کند قبل از بازکردن نمودار بدانید نتیجه چه پوششی دارد؛ شاخص‌های سالانهٔ بانک جهانی جدا از سری‌های رسمی داخلی نگه داشته شده‌اند.</p></div><span className="badge">{formatNumber(filtered.length)} سری داخلی · {formatNumber(worldBankMatches)} سری بین‌المللی</span></div><div className="catalog-evidence-grid"><div><span>منبع‌های نتیجه</span><strong>{formatNumber(new Set(filtered.map((s) => s.source)).size)}</strong><small>تعداد منبع‌های متمایز در فهرست فعلی</small></div><div><span>سری ماهانه</span><strong>{formatNumber(filtered.filter((s) => s.frequency === "monthly").length)}</strong><small>برای رصد روندهای کوتاه‌تر مناسب‌ترند</small></div><div><span>آخرین مشاهده</span><strong>{filtered.length ? formatDate(filtered.reduce((latest, s) => s.points.at(-1)!.date > latest ? s.points.at(-1)!.date : latest, filtered[0].points.at(-1)!.date)) : "—"}</strong><small>تاریخ مشاهده است، نه الزاماً تاریخ انتشار</small></div><div><span>کنترل تازگی</span><strong>{catalogStaleCount || catalogDelayedCount ? `${formatNumber(catalogStaleCount + catalogDelayedCount)} مورد` : "پایش فعال"}</strong><small>{catalogStaleCount || catalogDelayedCount ? `${formatNumber(catalogStaleCount)} قدیمی · ${formatNumber(catalogDelayedCount)} با تأخیر` : "برای سری‌های پایلوت موردی ثبت نشده است"}</small></div></div></section><div className="catalog-groups">{catalogView.map((domain) => <section className="panel catalog-section" key={domain.id}><div className="catalog-group-head"><div className="catalog-domain-copy"><h2>{domain.title}</h2><p>{domain.description}</p></div><span>{formatNumber(domain.count)} شاخص</span></div>{domain.subgroups.map((subgroup) => <div className="catalog-subgroup" key={subgroup.name}><div className="catalog-subgroup-head"><h3>{subgroup.name}</h3><span>{formatNumber(subgroup.items.length)}</span></div>{subgroup.items.map((s) => <button className="catalog-row" key={s.id} onClick={() => open(s.id)}><span className="catalog-dot" style={{ background: s.color }} /><span className="catalog-name"><strong>{s.title}</strong><small>{s.source} · {formatDate(s.points.at(-1)!.date)}</small></span><span className="catalog-source">{formatNumber(s.points.length)} مشاهده</span><span className="badge">{frequencyLabel(s.frequency)}</span>{catalogFreshnessLabel(catalogFreshnessStatus(s, checkedAt)) && <span className={`catalog-freshness catalog-freshness-${catalogFreshnessStatus(s, checkedAt)}`}>{catalogFreshnessLabel(catalogFreshnessStatus(s, checkedAt))}</span>}<ArrowLeft size={16} /></button>)}</div>)}</section>)}</div>{!filtered.length && !worldBankMatches && <div className="empty-state">شاخصی با این عبارت پیدا نشد.</div>}{!query && <p className="catalog-roadmap">حوزه‌های بعدی: سری‌های رسمی داخلی، داده‌های فصلی و ماهانه و مالیهٔ عمومی.</p>}</>}
      {view === "catalog" && <WorldBankMacro query={query} selectedId={route.macroId} onSelectedChange={(macroId) => navigate({ ...route, view: "catalog", macroId }, true, false)} />}
      {view === "method" && <Method series={series} />}
      </>}
    </div><footer className="footer"><span>اکونوتس © ۲۰۲۶ · اقتصاد کلان و بازارهای ایران</span><div><a href="/privacy">حریم خصوصی</a><a href="/terms">شرایط استفاده</a></div></footer></main>
  </div>;
}

"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Clipboard, Download, FileJson, Table2 } from "lucide-react";
import Chart from "./chart";
import { appHash, type ResearchCaseId } from "@/lib/app-route";
import { downloadCsv, formatDate, formatNumber, type Series } from "@/lib/data";
import { quarterlyCpiCase, sharedSessionCase, type CaseResult } from "@/lib/research-cases";
import { researchCaseCsvRows, researchCaseManifest } from "@/lib/research-case-exports";
import { dailyCaseDiagnostics } from "@/lib/research-case-diagnostics";
import { chartColors } from "@/lib/theme";
import { snapshotArchiveUrl, staticDataMode } from "@/lib/api";

type Range = 1 | 3 | 12 | null;
type Props = {
  series: Series[];
  snapshotAt: string | null;
  snapshotId: string | null;
  caseId?: ResearchCaseId;
  range: Range | undefined;
  onOpenCase: (id?: ResearchCaseId) => void;
  onRangeChange: (range: Range) => void;
  onOpenSeries: (id: string) => void;
};

type CaseDefinition = {
  id: ResearchCaseId;
  title: string;
  question: string;
  summary: string;
  method: string;
  limitations: string[];
  leftId: string;
  rightId: string;
  defaultRange: Range;
};

const definitions: CaseDefinition[] = [
  {
    id: "usd-tedpix",
    title: "دلار آزاد و شاخص کل بورس",
    question: "تغییرهای دلار آزادِ مبتنی بر تتر و شاخص کل، در دوره‌های مشاهدهٔ مشترک چه هم‌حرکتی تاریخی داشته‌اند؟",
    summary: "مقایسهٔ توصیفی تغییرهای دو سری در تاریخ‌های مشترک؛ نتیجه رابطهٔ علّی یا پیش‌بینی نیست.",
    method: "ابتدا سطح‌ها بر تاریخ مشاهدهٔ دقیق مشترک هم‌تراز می‌شوند. سپس بازده لگاریتمی بین دو مشاهدهٔ مشترکِ پی‌درپی محاسبه می‌شود. ضریب متحرک با پنجرهٔ ۶۰ زوج معتبر است.",
    limitations: [
      "دلار آزاد در این پرونده قیمت USDT/تومان والکس است؛ نرخ اسکناس یا حواله نیست.",
      "دادهٔ روزانه زمان انتشار منبع ندارد؛ این خروجی بازسازی اطلاعات در دسترسِ روز تصمیم نیست.",
      "روزهای پایانی جلسات دو بازار با هم منطبق نیستند. هر بازده نشان‌دهندهٔ فاصلهٔ واقعی میان دو تاریخ مشاهدهٔ مشترک است.",
      "همبستگی، حتی اگر زیاد باشد، تقدم علّی، قابلیت معامله یا پیش‌بینی را نشان نمی‌دهد.",
    ],
    leftId: "usd-free",
    rightId: "tedpix",
    defaultRange: 12,
  },
  {
    id: "liquidity-cpi",
    title: "نقدینگی و شاخص قیمت مصرف‌کننده",
    question: "رشد فصلی نقدینگی و CPI در پایان فصل‌های مشترک چگونه حرکت کرده‌اند؟",
    summary: "نمایش روند دو سنجهٔ فصلی و فصل‌های قابل‌مقایسه؛ به علت نمونهٔ کوچک، برآورد رابطه یا اثر عرضه نمی‌شود.",
    method: "فقط سطح‌های دارای تاریخ پایان فصلِ دقیقاً مشترک نگه داشته می‌شوند. تغییر فصل‌به‌فصل با رشد ساده محاسبه می‌شود؛ دوره‌های غیرمتوالی حذف می‌شوند و مقدار گمشده پر نمی‌شود.",
    limitations: [
      "نرخ‌های تورم منتشرشده جایگزین سطح خام CPI نیستند و برای ادامهٔ سطح آن به‌کار نمی‌روند.",
      "در نبود زمان انتشار مشاهدات، دادهٔ گذشته را نمی‌توان به‌صورت آینده‌نگر بازسازی کرد؛ پوشش انتشار نمونه بالاتر آمده است.",
      "نمونهٔ فصلی محدود است و این پرونده مبنای آزمون وقفه، برآورد اثر یا پیش‌بینی نیست.",
      "تغییرهای هم‌زمان به‌تنهایی رابطهٔ علّی را اثبات نمی‌کنند.",
    ],
    leftId: "liquidity",
    rightId: "cpi-ir-cbi",
    defaultRange: null,
  },
];

function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `econotes-${name}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SourceLink({ item, onClick }: { item: Series; onClick: (id: string) => void }) {
  return <button className="case-source-link" onClick={() => onClick(item.id)}>{item.title} <span>{item.source}</span><ArrowLeft size={14} /></button>;
}

function CaseCard({ definition, series, onOpen }: { definition: CaseDefinition; series: Series[]; onOpen: () => void }) {
  const left = series.find((item) => item.id === definition.leftId);
  const right = series.find((item) => item.id === definition.rightId);
  const complete = Boolean(left?.points.length && right?.points.length);
  const result = left && right ? definition.id === "usd-tedpix"
    ? sharedSessionCase(left, right, definition.defaultRange)
    : quarterlyCpiCase(left, right, definition.defaultRange) : null;
  return <article className="panel research-case-card">
    <div className="case-card-top"><span className="badge badge-accent">{definition.id === "usd-tedpix" ? "روزانه · ۱۲ ماه" : "فصلی · کل دوره"}</span><span className={complete ? "case-coverage-dot" : "case-coverage-dot unavailable"} /></div>
    <h2>{definition.title}</h2>
    <p className="case-question">{definition.question}</p>
    <div className="case-card-sample">
      {result ? <><strong>{formatNumber(result.observations.length)}</strong><span>زوج تغییر قابل‌محاسبه</span><small>{result.firstDate ? formatDate(result.firstDate) : "—"} تا {result.lastDate ? formatDate(result.lastDate) : "—"}</small></> : <span>یکی از سری‌های موردنیاز در این بسته موجود نیست.</span>}
    </div>
    <button className="primary-button" onClick={onOpen} disabled={!complete}>باز کردن پرونده <ArrowLeft size={15} /></button>
  </article>;
}

function DataTable({ rows, isQuarterly }: { rows: CaseResult["observations"]; isQuarterly: boolean }) {
  return <div className="table-scroll research-data-scroll" role="region" aria-label="جدول دادهٔ تحلیل" tabIndex={0}>
    <table className="risk-table research-data-table">
      <caption className="visually-hidden">سطح‌های اصلی و تغییرهای محاسبه‌شده بین هر دو مشاهده</caption>
      <thead><tr><th scope="col">از</th><th scope="col">تا</th><th scope="col">روز بین مشاهده‌ها</th><th scope="col">{isQuarterly ? "نقدینگی · قبل" : "دلار · قبل"}</th><th scope="col">{isQuarterly ? "نقدینگی · بعد" : "دلار · بعد"}</th><th scope="col">{isQuarterly ? "CPI · قبل" : "شاخص کل · قبل"}</th><th scope="col">{isQuarterly ? "CPI · بعد" : "شاخص کل · بعد"}</th><th scope="col">{isQuarterly ? "رشد نقدینگی" : "بازده دلار"}</th><th scope="col">{isQuarterly ? "رشد CPI" : "بازده شاخص کل"}</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.date}><td>{formatDate(row.previousDate)}</td><td>{formatDate(row.date)}</td><td>{formatNumber(row.intervalDays, 0)}</td><td>{formatNumber(row.leftPreviousLevel, isQuarterly ? 1 : 0)}</td><td>{formatNumber(row.leftLevel, isQuarterly ? 1 : 0)}</td><td>{formatNumber(row.rightPreviousLevel, isQuarterly ? 1 : 0)}</td><td>{formatNumber(row.rightLevel, isQuarterly ? 1 : 0)}</td><td>{formatNumber(row.leftChange, 3)}٪</td><td>{formatNumber(row.rightChange, 3)}٪</td></tr>)}</tbody>
    </table>
    {!rows.length && <p className="research-empty">در این بازه زوج متوالی قابل‌محاسبه‌ای پیدا نشد.</p>}
  </div>;
}

function CoverageDots({ result }: { result: CaseResult }) {
  const count = Math.max(0, result.commonLevels - 1);
  const validChanges = result.observations.length;
  const expected = count;
  const validDates = new Set(result.observations.map((observation) => observation.date));
  return <div className="case-coverage-chart" role="img" aria-label={`${formatNumber(result.commonLevels)} سطح فصل مشترک و ${formatNumber(validChanges)} تغییر معتبر از ${formatNumber(expected)} فاصلهٔ ممکن`}>
    <div className="case-coverage-dots">{result.leftLevels.slice(1, 41).map((point) => <span key={point.date} className={validDates.has(point.date) ? "covered" : "not-covered"} />)}</div>
    <div className="case-coverage-legend"><span><i className="covered" /> فاصلهٔ فصل دارای تغییر</span><span><i className="not-covered" /> فاصلهٔ حذف‌شده</span></div>
    <p>{formatNumber(validChanges)} تغییر از {formatNumber(expected)} فاصلهٔ ممکن؛ {result.omittedInvalid ? `${formatNumber(result.omittedInvalid)} فاصله حذف شد چون فصل‌ها متوالی نبودند یا مقدار معتبر نبود.` : "همهٔ فاصله‌های مشترک، فصل‌به‌فصل و قابل‌محاسبه‌اند."}</p>
  </div>;
}

function sourceCoverage(item: Series, selectedDates: Set<string>) {
  const sample = item.points.filter((point) => selectedDates.has(point.date));
  const published = sample.filter((point) => Boolean(point.sourcePublishedAt)).length;
  return { published, total: sample.length };
}

export default function ResearchCases({ series, snapshotAt, snapshotId, caseId, range, onOpenCase, onRangeChange, onOpenSeries }: Props) {
  const [copied, setCopied] = useState(false);
  const definition = definitions.find((item) => item.id === caseId);
  if (!definition) {
    return <section className="research-cases" aria-label="پرونده‌های پژوهشی">
      <div className="page-intro compact research-cases-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> تحلیل کلان</div><h1>پرونده‌های پژوهشی</h1><p>هر پرونده پرسش، روش، دادهٔ پشتیبان و محدودیت‌های خودش را دارد. خروجی‌ها توصیفی‌اند و با بستهٔ دادهٔ مشخص قابل دریافت هستند.</p></div></div>
      <div className="research-case-grid">{definitions.map((item) => <CaseCard key={item.id} definition={item} series={series} onOpen={() => onOpenCase(item.id)} />)}</div>
      <details className="panel advanced-tools"><summary>ابزارهای عمومی و تحلیل‌های تکمیلی</summary><p>این ابزارها برای کاوش عمومی‌اند. نتایج آن‌ها جای روش ثابت پرونده‌های بالا را نمی‌گیرند.</p><div>
        <button className="outline-button" onClick={() => { window.location.hash = "#/analysis/tools/relationships"; }}>روابط دلخواه</button>
        <button className="outline-button" onClick={() => { window.location.hash = "#/analysis/tools/scenario"; }}>سناریوی تاریخی</button>
      </div></details>
    </section>;
  }

  const left = series.find((item) => item.id === definition.leftId);
  const right = series.find((item) => item.id === definition.rightId);
  if (!left || !right || !left.points.length || !right.points.length) {
    return <section className="research-cases"><button className="text-action" onClick={() => onOpenCase()}><ArrowRight size={15} /> فهرست پرونده‌ها</button><div className="panel research-empty" role="status"><h1>{definition.title}</h1><strong>insufficient_data</strong><p>برای بازتولید این پرونده، سری‌های {definition.leftId} و {definition.rightId} لازم‌اند. در بستهٔ فعلی حداقل یکی در دسترس نیست.</p></div></section>;
  }

  const selectedRange = range === undefined ? definition.defaultRange : range;
  const result = definition.id === "usd-tedpix"
    ? sharedSessionCase(left, right, selectedRange)
    : quarterlyCpiCase(left, right, selectedRange);
  const isQuarterly = definition.id === "liquidity-cpi";
  const inflationRates = isQuarterly ? ["cpi-mom-cbi", "cpi-yoy-cbi"].map((id) => series.find((item) => item.id === id)) : [];
  const selectedDates = new Set(result.leftLevels.map((point) => point.date));
  const sourceLeft = sourceCoverage(left, selectedDates);
  const sourceRight = sourceCoverage(right, selectedDates);
  const pairedLeft = result.leftChanges;
  const pairedRight = result.rightChanges;
  const changeUnit = isQuarterly ? "%" : "درصد بازده لگاریتمی";
  const dates = pairedLeft.map((point) => point.date);
  const rolling = result.rolling;
  const url = appHash({ view: "analysis", caseId: definition.id, range: selectedRange });
  const diagnostics = isQuarterly ? null : dailyCaseDiagnostics(result, left.points);
  const lag = diagnostics?.lag ?? [];
  const halves = diagnostics?.halves ?? [];
  const regimes = diagnostics?.regimes ?? [];
  const csvRows = researchCaseCsvRows(definition.id, result, left, right);
  const archiveUrl = staticDataMode ? snapshotArchiveUrl(snapshotId) : null;
  const downloadManifest = () => downloadJson(
    `${definition.id}-manifest`,
    researchCaseManifest(definition.id, result, left, right, selectedRange, snapshotAt, snapshotId, archiveUrl ? new URL(archiveUrl, window.location.href).toString() : null),
  );
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.href).toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  };

  return <section className="research-cases" aria-label={`پروندهٔ ${definition.title}`}>
    <header className="research-case-header">
      <div><div className="eyebrow"><span className="eyebrow-line" /> پروندهٔ پژوهشی · توصیفی</div><h1>{definition.title}</h1><p>{definition.question}</p></div>
      <span className="badge badge-accent">روش {isQuarterly ? "فصلی" : "روزانه"}</span>
    </header>

    <div className="research-case-toolbar">
      <button className="text-action" onClick={() => onOpenCase()}><ArrowRight size={15} /> فهرست پرونده‌ها</button>
      <div className="research-actions">
        <button className="outline-button" onClick={() => void copyLink()}><Clipboard size={14} />{copied ? "پیوند کپی شد" : "کپی پیوند پرونده"}</button>
        <button className="outline-button" onClick={() => downloadCsv(definition.id, csvRows)}><Download size={14} /> دریافت CSV</button>
        <button className="outline-button" onClick={downloadManifest}><FileJson size={14} /> داده و شناسنامهٔ JSON</button>
      </div>
    </div>

    <div className="panel research-question">
      <span className="panel-kicker">یافته و دامنهٔ ادعا</span>
      <p>{definition.summary}</p>
      <div className="research-key-stats">
        <div><span>تغییرهای هم‌تراز</span><strong>{formatNumber(result.observations.length)}</strong></div>
        <div><span>بازهٔ محاسبه</span><strong>{result.firstDate ? formatDate(result.firstDate) : "—"} تا {result.lastDate ? formatDate(result.lastDate) : "—"}</strong></div>
        {definition.id === "usd-tedpix" && <div><span>همبستگی نمونه</span><strong>{result.correlation === null ? "—" : formatNumber(result.correlation, 3)}</strong></div>}
      </div>
      {definition.id === "usd-tedpix" && <p className="research-caveat">ضریب همبستگی خلاصه‌ای از نمونهٔ انتخاب‌شده است. تا شکل‌گیری نخستین پنجرهٔ ۶۰ زوج، ضریب متحرک موجود نیست؛ در هر دو حالت، هم‌حرکتی تاریخی جای استدلال علّی یا راهبرد معامله را نمی‌گیرد.</p>}
    </div>

    <div className="panel research-controls">
      <div><strong>بازهٔ داده</strong><span>بازه از آخرین مشاهدهٔ مشترک محاسبه می‌شود؛ اگر روز متناظر وجود نداشته باشد، آخرین روز ماه مبناست.</span></div>
      <div className="period-tabs" role="group" aria-label="بازهٔ دادهٔ پرونده">
        {([1, 3, 12, null] as const).map((value) => <button key={String(value)} type="button" aria-pressed={selectedRange === value} className={selectedRange === value ? "selected" : ""} onClick={() => onRangeChange(value)}>{value === null ? "کل دوره" : `${formatNumber(value)} ماه`}</button>)}
      </div>
      {snapshotAt && <small>زمان ساخت snapshot داده: {formatDate(snapshotAt.slice(0, 10))}</small>}
    </div>

    {isQuarterly ? <section className="panel research-figure" aria-label="نمودار رشد فصلی نقدینگی و CPI">
      <div className="panel-header"><div><span className="panel-kicker">دو پنل · محور زمان مشترک</span><h2>تغییر فصلی در پایان فصل‌های مشترک</h2></div><span className="badge">{formatNumber(result.observations.length)} زوج</span></div>
      <div className="research-two-charts">
        <article><h3>{left.shortTitle} · درصد رشد فصلی</h3><Chart points={pairedLeft} name={`${left.shortTitle} · رشد فصلی`} color={left.color} referenceLine={0} area={false} type="line" height={270} unit="٪ در فصل" sharedDates={dates} syncGroup="research-quarterly" smooth={false} /></article>
        <article><h3>{right.shortTitle} · درصد رشد فصلی</h3><Chart points={pairedRight} name={`${right.shortTitle} · رشد فصلی`} color={right.color} referenceLine={0} area={false} type="line" height={270} unit="٪ در فصل" sharedDates={dates} syncGroup="research-quarterly" smooth={false} /></article>
      </div>
      <p className="research-chart-note">فقط تغییرهای فصل‌به‌فصل نمایش داده شده‌اند. مقدارهای خامِ دو سری واحدهای متفاوت دارند و در دو پنل جدا قرار گرفته‌اند.</p>
    </section> : <>
      <section className="panel research-figure" aria-label="بازده دلار آزاد و شاخص کل در بازه‌های مشاهدهٔ مشترک">
        <div className="panel-header"><div><span className="panel-kicker">نمودار اصلی ۱ · دو محور مستقل</span><h2>بازده بین دو مشاهدهٔ مشترک</h2></div><span className="badge">{formatNumber(result.observations.length)} زوج تغییر</span></div>
        <div className="research-two-charts">
          <article><h3>{left.shortTitle} · بازده لگاریتمی درصدی</h3><Chart points={pairedLeft} name={`${left.shortTitle} · بازده`} color={left.color} referenceLine={0} area={false} type="line" height={270} unit={changeUnit} sharedDates={dates} syncGroup="research-daily" smooth={false} /></article>
          <article><h3>{right.shortTitle} · بازده لگاریتمی درصدی</h3><Chart points={pairedRight} name={`${right.shortTitle} · بازده`} color={right.color} referenceLine={0} area={false} type="line" height={270} unit={changeUnit} sharedDates={dates} syncGroup="research-daily" smooth={false} /></article>
        </div>
        <p className="research-chart-note">هر دو پنل از تاریخ‌های یکسان استفاده می‌کنند. هر نقطه تغییر را از مشاهدهٔ مشترک قبلی تا تاریخ فعلی می‌سنجد؛ فاصلهٔ روزها در جدول داده آمده است.</p>
      </section>
      <section className="panel research-figure" aria-label="همبستگی متحرک ۶۰ مشاهده‌ای">
        <div className="panel-header"><div><span className="panel-kicker">نمودار اصلی ۲ · فقط توصیفی</span><h2>همبستگی متحرک با پنجرهٔ ۶۰ زوج</h2></div><span className="badge">۶۰ تغییر هم‌تراز</span></div>
        <Chart points={rolling} name="همبستگی متحرک · پنجرهٔ ۶۰ زوج" color={chartColors.secondary} referenceLine={0} referenceLabel="همبستگی صفر" area={false} domain={[-1, 1]} type="line" height={300} unit="همبستگی" smooth={false} />
        <p className="research-chart-note">هر نقطه از ۶۰ زوج تغییرِ مشاهده‌شدهٔ اخیر محاسبه شده است. بازه‌های فاقد ۶۰ زوج، خالی می‌مانند.</p>
      </section>
    </>}

    {isQuarterly && <section className="panel research-coverage-panel"><div className="panel-header"><div><span className="panel-kicker">پوشش داده</span><h2>فصل‌های مشترک قابل‌مقایسه</h2></div><span className="badge">{formatNumber(result.commonLevels)} سطح مشترک</span></div><CoverageDots result={result} /></section>}

    {isQuarterly && <section className="panel research-method-panel" aria-label="نرخ‌های تورم جدا از سطح CPI">
      <div className="panel-header"><div><span className="panel-kicker">زمینهٔ جداگانه</span><h2>آخرین نرخ‌های تورم در بسته</h2></div></div>
      <p>این نرخ‌ها به نمونه و محاسبات فصلی پرونده اضافه نمی‌شوند و سطح CPI را ادامه نمی‌دهند. تاریخ‌ها دورهٔ مشاهده‌اند.</p>
      <div className="research-source-list">{inflationRates.map((item, index) => {
        const latest = item?.points.at(-1);
        return item && latest ? <div key={item.id}><SourceLink item={item} onClick={onOpenSeries} /><span>{formatNumber(latest.value, 2)}٪ · {formatDate(latest.date)}</span></div> : <span key={index}>{index === 0 ? "تورم ماهانه" : "تورم نقطه‌به‌نقطه"}: داده موجود نیست</span>;
      })}</div>
    </section>}

    {!isQuarterly && <details className="panel research-advanced"><summary>جزئیات پایداری و وقفه‌ها</summary>
      <p>همهٔ مقایسه‌ها روی همان زوج‌های روزانه انجام می‌شوند. وقفهٔ مثبت یعنی تغییر دلار پیش از تغییر شاخص کل قرار گرفته است؛ تقدم زمانی به‌تنهایی رابطهٔ علّی نمی‌سازد.</p>
      <div className="table-scroll"><table className="risk-table"><caption className="visually-hidden">همبستگی با وقفه و شمار نمونه</caption><thead><tr><th>وقفهٔ دلار</th><th>همبستگی با تغییر شاخص کل</th><th>زوج‌های معتبر</th></tr></thead><tbody>{lag.map((row) => <tr key={row.lag}><th scope="row">{row.lag === 0 ? "هم‌زمان" : `${formatNumber(row.lag)} مشاهدهٔ مشترک پیش‌تر`}</th><td>{row.count < 10 ? "کمتر از ۱۰ زوج" : row.value === null ? "قابل‌محاسبه نیست" : formatNumber(row.value, 3)}</td><td>{formatNumber(row.count)}</td></tr>)}</tbody></table></div>
      <div className="table-scroll"><table className="risk-table"><caption className="visually-hidden">مقایسهٔ همبستگی دو نیمهٔ زمانی</caption><thead><tr><th>نیمه</th><th>از</th><th>تا</th><th>زوج‌ها</th><th>همبستگی هم‌زمان</th></tr></thead><tbody>{halves.map((row) => <tr key={row.period}><th scope="row">{row.period === "first" ? "نیمهٔ اول" : "نیمهٔ دوم"}</th><td>{row.startDate ? formatDate(row.startDate) : "—"}</td><td>{row.endDate ? formatDate(row.endDate) : "—"}</td><td>{formatNumber(row.count)}</td><td>{row.count < 30 ? "کمتر از ۳۰ زوج" : row.correlation === null ? "قابل‌محاسبه نیست" : formatNumber(row.correlation, 3)}</td></tr>)}</tbody></table></div>
      <div className="table-scroll"><table className="risk-table"><caption className="visually-hidden">همبستگی بر پایهٔ رژیم نوسان دلار</caption><thead><tr><th>رژیم نوسان دلار</th><th>زوج‌ها</th><th>همبستگی هم‌زمان</th></tr></thead><tbody>{regimes.map((row) => <tr key={row.state}><th scope="row">{row.state === "high" ? "نوسان بالا" : "نوسان معمولی"}</th><td>{formatNumber(row.count)}</td><td>{row.count < 30 ? "کمتر از ۳۰ زوج" : row.correlation === null ? "قابل‌محاسبه نیست" : formatNumber(row.correlation, 3)}</td></tr>)}</tbody></table></div>
      <p>رژیم نوسان فقط وقتی برچسب می‌خورد که آستانه از تاریخچهٔ پیشین ساخته شده باشد؛ برچسب قدیمی‌تر از ۷ روز برای تاریخ تغییر به‌کار نمی‌رود. تاریخچهٔ موردنیاز و تنظیمات این محاسبه در شناسنامهٔ JSON آمده است.</p>
    </details>}

    <section className="panel research-method-panel">
      <div className="panel-header"><div><span className="panel-kicker">روش و منبع</span><h2>تعریف خروجی و محدودیت‌ها</h2></div><span className="badge badge-accent">نسخهٔ روش ۱.۰.۱</span></div>
      <p>{definition.method}</p>
      <div className="research-source-list"><SourceLink item={left} onClick={onOpenSeries} /><SourceLink item={right} onClick={onOpenSeries} /></div>
      <div className="research-provenance"><span>انتشار منبع در نمونه: {left.shortTitle}، {formatNumber(sourceLeft.published)} از {formatNumber(sourceLeft.total)} · {right.shortTitle}، {formatNumber(sourceRight.published)} از {formatNumber(sourceRight.total)}</span><span>زمان ساخت snapshot: {snapshotAt ?? "نامعلوم"} · بازهٔ محاسبه: {result.firstDate ?? "—"} تا {result.lastDate ?? "—"}</span>{snapshotId && <span>شناسهٔ محتوای داده: <code dir="ltr">{snapshotId}</code></span>}{archiveUrl && <span><a href={archiveUrl} target="_blank" rel="noopener noreferrer">دریافت snapshot آرشیوشده</a> · در دسترس بودن به انتشار آرشیو بستگی دارد.</span>}</div>
      <ul className="research-limitations">{definition.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>

    <section className="panel research-table-panel"><div className="panel-header"><div><span className="panel-kicker">دادهٔ قابل‌دسترسی</span><h2><Table2 size={17} /> جدول فصل‌ها و تغییرها</h2></div><span className="badge">{formatNumber(result.observations.length)} ردیف</span></div><DataTable rows={result.observations} isQuarterly={isQuarterly} /></section>
    <div className="research-footer-actions"><a className="outline-button" href={url}><Clipboard size={14} /> پیوند مستقیم این بازه</a><button className="outline-button" onClick={() => downloadCsv(definition.id, csvRows)}><Download size={14} /> دریافت CSV همین بازه</button><button className="outline-button" onClick={downloadManifest}><FileJson size={14} /> دریافت داده و شناسنامه</button></div>
  </section>;
}

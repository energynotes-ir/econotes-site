"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { formatDate, formatNumber } from "@/lib/data";
import styles from "./indicators.module.css";

type Metadata = {
  last_observation: string;
  observations: number;
  latest: { volatility_30d_pct: number | null; price_toman: number };
};

function publicReportUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "app.powerbi.com" && url.pathname === "/view" && Boolean(url.searchParams.get("r")) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export default function Indicators() {
  const [data, setData] = useState<Metadata | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [frameKey, setFrameKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const responses = await Promise.all(["fx-volatility-30d.json", "reports.json"].map((name) => fetch(`/data/indicators/${name}`, { signal: controller.signal, cache: "no-store" })));
        if (responses.some((response) => !response.ok)) throw new Error("fetch");
        const [metadata, config] = await Promise.all(responses.map((response) => response.json()));
        if (controller.signal.aborted) return;
        const value = config["fx-volatility-30d"]?.embedUrl;
        const url = publicReportUrl(value);
        if (value != null && !url) throw new Error("invalid-report");
        setData(metadata);
        setReport(url);
      } catch {
        if (!controller.signal.aborted) setError("گزارش دریافت نشد. دوباره تلاش کنید.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return <section className={styles.workspace} aria-labelledby="indicators-heading">
    <div className="page-intro compact"><div><div className="eyebrow"><span className="eyebrow-line" /> پایش اقتصاد کلان</div><h1 id="indicators-heading">شاخص‌ها</h1><p>سنجه‌هایی برای دنبال‌کردن وضعیت اقتصاد و بازارها، همراه با تعریف و روش محاسبه.</p></div></div>
    <div className={styles.heading}><div><span className="badge">نمونهٔ آزمایشی</span><h2>نوسان دلار آزاد</h2><p>شدت تغییر قیمت روزانهٔ تتر در یک پنجرهٔ ۳۰روزه.</p></div><span className={styles.engine}>Power BI</span></div>
    {loading ? <div className="panel empty-state" role="status">در حال دریافت گزارش…</div> : error ? <div className="data-alert" role="alert"><span>{error}</span><button className="outline-button" onClick={() => setAttempt((n) => n + 1)}>تلاش دوباره</button></div> : <>
      {data && <dl className={styles.metrics}><div><dt>آخرین نوسان روزانه</dt><dd>{data.latest.volatility_30d_pct === null ? "—" : `${formatNumber(data.latest.volatility_30d_pct, 2)}٪`}</dd></div><div><dt>آخرین مشاهده</dt><dd>{formatDate(data.last_observation)}</dd></div><div><dt>دادهٔ پایه</dt><dd>تتر / تومان · والکس</dd></div></dl>}
      <article className={`panel ${styles.report}`} aria-label="گزارش نوسان دلار آزاد در Power BI">
        <div className={styles.reportToolbar}><h3>روند نوسان، قیمت و افت از اوج</h3>{report && <div><button className="outline-button" onClick={() => setFrameKey((n) => n + 1)}><RefreshCw size={14} />بارگذاری دوباره</button><a className="outline-button" href={report} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />نمایش بزرگ‌تر</a></div>}</div>
        {report ? <><iframe key={frameKey} className={styles.frame} src={report} title="گزارش تعاملی نوسان دلار آزاد · Power BI" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /><p className={styles.caption}>تاریخ دادهٔ گزارش در خود Power BI نمایش داده می‌شود. در صورت مشکل در نمایش، «نمایش بزرگ‌تر» را باز کنید.</p></> : <div className={styles.pending}><h3>گزارش Power BI هنوز منتشر نشده است</h3><p>داده و فایل پروژه آماده‌اند. پس از انتشار عمومی گزارش، نمودار تعاملی در همین بخش نمایش داده می‌شود.</p><a className="outline-button" href="/data/indicators/econotes-powerbi-demo.zip" download><Download size={16} />دریافت پروژهٔ آزمایشی Power BI</a></div>}
      </article>
    </>}
    <details className={`panel ${styles.method}`}><summary>تعریف و روش محاسبه</summary><div><p>بازده هر روز برابر است با ۱۰۰ × لگاریتم نسبت قیمت پایانی امروز به دیروز. نوسان، انحراف معیار نمونه‌ای ۳۰ بازده روزانهٔ متوالی است و سالانه‌سازی نمی‌شود. مقدار بالاتر یعنی پراکندگی بیشتر تغییرات روزانه؛ جهت حرکت قیمت را نشان نمی‌دهد.</p><p>دادهٔ مفقود پر نمی‌شود. بعد از هر فاصله در تاریخ‌ها، محاسبه تا جمع‌شدن دوبارهٔ ۳۰ بازده متوالی متوقف می‌شود. افت از اوج نیز فاصلهٔ درصدی قیمت با بیشترین قیمت مشاهده‌شده تا همان روز است.</p><p>این نمونه برای ارزیابی نمایش Power BI است. شاخص استرس مالی، سنجهٔ نااطمینانی یا پیش‌بینی بازار محسوب نمی‌شود. تتر جانشین نرخ دلار آزاد است و ممکن است با معاملات نقدی دلار تفاوت داشته باشد.</p><a className="text-action" href="/data/indicators/fx-volatility-30d.csv" download><Download size={15} />دریافت داده و محاسبات CSV</a></div></details>
    <p className={styles.roadmap}>شاخص‌های استرس مالی، نااطمینانی و بخش خارجی پس از بررسی روش و داده‌های موردنیاز اضافه می‌شوند.</p>
  </section>;
}

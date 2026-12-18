"use client";

import { useEffect, useMemo, useState } from "react";
import { Landmark, Search } from "lucide-react";
import Chart from "./chart";
import { chartColors } from "@/lib/theme";
import { formatDate, formatNumber, type Point } from "@/lib/data";
import { apiUrl } from "@/lib/api";
import { bondQuality } from "@/lib/bond-quality";

type Bond = {
  instrument_id: string;
  ticker: string;
  security_title: string;
  bond_type: "treasury" | "coupon";
  last_traded_date: string;
  jalali_last_traded_date: string;
  price: number;
  maturity_date: string;
  jalali_maturity_date: string;
  ytm: number;
  simple_return: number | null;
  archived?: boolean;
};

type Snapshot = {
  snapshot_at: string | null;
  risk_free: { value: number; count: number; date: string; jalali_date: string } | null;
  bonds: Bond[];
  historical_bonds: Bond[];
};

function Summary({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="panel bond-summary"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

export default function BondMarket() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [history, setHistory] = useState<Point[]>([]);
  const [estimatedHistory, setEstimatedHistory] = useState<Point[]>([]);
  const [selectedBond, setSelectedBond] = useState<Bond | null>(null);
  const [selectedBondHistory, setSelectedBondHistory] = useState<Point[]>([]);
  const [bondHistoryLoading, setBondHistoryLoading] = useState(false);
  const [bondHistoryError, setBondHistoryError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"all" | "treasury" | "coupon">("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (selectedBond && !bondHistoryLoading) {
      document.getElementById("bond-selected-history")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [bondHistoryLoading, selectedBond]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(apiUrl("bonds")).then((response) => {
        if (!response.ok) throw new Error("دادهٔ اوراق بارگذاری نشد.");
        return response.json() as Promise<Snapshot>;
      }),
      fetch(apiUrl("series/yield?limit=1000")).then(async (response) => {
        if (!response.ok) return [] as Point[];
      const result = await response.json() as { points: Point[] };
      return result.points;
      }),
      fetch(apiUrl("series/yield-history?limit=5000")).then(async (response) => {
        if (!response.ok) return [] as Point[];
        const result = await response.json() as { points: Point[] };
        return result.points;
      }),
    ]).then(([bondData, points, estimates]) => {
      if (!active) return;
      setSnapshot(bondData);
      setHistory(points);
      setEstimatedHistory(estimates);
      if (!bondData.bonds.length && !bondData.historical_bonds.length) setError("برای نمایش اوراق، داده‌ای در دسترس نیست.");
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "دریافت داده ناموفق بود.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const currentBonds = useMemo(() => snapshot?.bonds ?? [], [snapshot]);
  const bonds = useMemo(() => {
    const currentIds = new Set(currentBonds.map((bond) => bond.instrument_id));
    const archive = (snapshot?.historical_bonds ?? [])
      .filter((bond) => !currentIds.has(bond.instrument_id))
      .map((bond) => ({ ...bond, archived: true }));
    return [...currentBonds, ...archive];
  }, [currentBonds, snapshot]);
  const treasury = currentBonds.filter((bond) => bond.bond_type === "treasury" && /اخزا|سخاب/.test(bond.ticker));
  const couponBonds = currentBonds.filter((bond) => bond.bond_type === "coupon");
  const qualityById = useMemo(() => new Map(bonds.map((bond) => [bond.instrument_id, bondQuality(bond, snapshot?.snapshot_at ?? null)])), [bonds, snapshot?.snapshot_at]);
  const usableTreasury = treasury.filter((bond) => qualityById.get(bond.instrument_id) === "current");
  const usableCouponBonds = couponBonds.filter((bond) => qualityById.get(bond.instrument_id) === "current");
  const excludedCount = currentBonds.length - usableTreasury.length - usableCouponBonds.length;
  const filtered = useMemo(() => bonds.filter((bond) =>
    (kind === "all" || bond.bond_type === kind) &&
    `${bond.ticker} ${bond.security_title}`.toLowerCase().includes(search.trim().toLowerCase())), [bonds, kind, search]);
  const curve = usableTreasury.map((bond) => ({ date: bond.maturity_date, value: bond.ytm, symbol: `${bond.ticker} · معامله ${bond.jalali_last_traded_date}` }));
  const couponCurve = usableCouponBonds.map((bond) => ({ date: bond.maturity_date, value: bond.ytm, symbol: `${bond.ticker} · معامله ${bond.jalali_last_traded_date}` }));
  const simpleReturns = usableTreasury.filter((bond) => bond.simple_return !== null)
    .map((bond) => ({ date: bond.maturity_date, value: bond.simple_return!, symbol: `${bond.ticker} · معامله ${bond.jalali_last_traded_date}` }));

  const showBondHistory = async (bond: Bond) => {
    setSelectedBond(bond);
    setSelectedBondHistory([]);
    setBondHistoryError("");
    setBondHistoryLoading(true);
    try {
      const response = await fetch(apiUrl(`bonds/${bond.instrument_id}/history?limit=5000`));
      if (!response.ok) throw new Error("تاریخچه معاملات این نماد دریافت نشد.");
      const result = await response.json() as { points: Point[] };
      setSelectedBondHistory(result.points);
    } catch (reason) {
      setBondHistoryError(reason instanceof Error ? reason.message : "دریافت تاریخچه ناموفق بود.");
    } finally {
      setBondHistoryLoading(false);
    }
  };

  return <>
    <div className="page-intro compact bond-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> بازار بدهی ایران</div><h1>بازده اوراق بدهی</h1><p>بازده و قیمت اوراق اخزا، سخاب و اوراق کوپنی را بر حسب سررسید مقایسه کنید. نماد و تاریخ معامله را با بردن نشانگر روی هر نقطه ببینید.</p></div><div className="bond-source"><Landmark size={20} /><span>فرابورس ایران · YTM</span></div></div>

    {error && <div className={`panel bond-notice ${bonds.length ? "" : "bond-notice-warning"}`} role="status">{error}</div>}
    {snapshot && <div className="panel bond-notice bond-notice-warning" role="status">در نمودارهای سررسید فقط قیمت مثبت و معاملهٔ حداکثر ۷ روز پیش از تاریخ بارگیری بسته نمایش داده می‌شود؛ {formatNumber(excludedCount)} رکورد سایر اوراق یا فاقد شرایط‌اند. این معیار تازگی پایلوت، معامله‌پذیری یا تازگی داده در امروز را تضمین نمی‌کند. همهٔ رکوردها در جدول باقی می‌مانند.</div>}

    <div className="bond-summary-grid">
      <Summary label="میانگین بازده اخزا / سخاب در بسته" value={snapshot?.risk_free ? `${formatNumber(snapshot.risk_free.value, 2)}٪` : "—"} detail={snapshot?.risk_free ? `${formatNumber(snapshot.risk_free.count)} نماد · معامله ${formatDate(snapshot.risk_free.date)}` : "بدون مشاهده"} />
      <Summary label="اخزا و سخاب در منبع" value={formatNumber(treasury.length)} detail={`${formatNumber(bonds.filter((bond) => bond.archived).length)} نماد دیگر در آرشیو معاملات`} />
      <Summary label="اوراق کوپنی در منبع" value={formatNumber(couponBonds.length)} detail="شمار رکوردهای بسته؛ نه تأیید معامله‌پذیری" />
      <Summary label="آخرین بارگیری داده" value={snapshot?.snapshot_at ? new Date(snapshot.snapshot_at).toLocaleDateString("fa-IR") : "—"} detail={snapshot?.snapshot_at ? new Date(snapshot.snapshot_at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) : loading ? "در حال بارگیری" : "زمان ثبت نشده"} />
    </div>

    <div className="bond-primary-chart">
      <section className="panel bond-chart-panel"><div className="panel-header"><div><span className="panel-kicker">منحنی سررسید</span><h3>YTM اوراق اخزا و سخاب</h3></div><span className="badge badge-accent">درصد سالانه</span></div>{curve.length ? <Chart points={curve} name="YTM اوراق اخزا و سخاب" color={chartColors.positive} type="scatter" area={false} height={315} unit="٪ سالانه" /> : <div className="bond-chart-empty">داده منحنی هنوز دریافت نشده است.</div>}<p className="bond-chart-caption">هر نقطه یک نماد است؛ محور افقی تاریخ سررسید و محور عمودی YTM است. تاریخ آخرین معامله نیز در راهنمای نقطه می‌آید.</p></section>
    </div>

    {selectedBond && <section id="bond-selected-history" className="panel bond-chart-panel bond-selected-history"><div className="panel-header"><div><span className="panel-kicker">تاریخچه نماد انتخاب‌شده</span><h3>{selectedBond.ticker} · YTM برآوردی روزانه</h3></div><button className="badge bond-history-clear" onClick={() => { setSelectedBond(null); setSelectedBondHistory([]); }}>بستن نمودار</button></div>{bondHistoryLoading ? <div className="bond-chart-empty">در حال خواندن آرشیو معاملات…</div> : bondHistoryError ? <div className="bond-chart-empty">{bondHistoryError}</div> : selectedBondHistory.length ? <Chart points={selectedBondHistory} name={`${selectedBond.ticker} · YTM برآوردی`} color={chartColors.accent} area={false} height={270} unit="٪ سالانه" /> : <div className="bond-chart-empty">برای این نماد معامله تاریخی در TSETMC پیدا نشد.</div>}<p className="bond-chart-caption">قیمت، تاریخ معامله و نماد را در راهنمای نمودار ببینید. بازده از قیمت معامله و تاریخ سررسید منتشرشده در فرابورس محاسبه شده است.</p></section>}

    <section className="panel bond-table-panel"><div className="panel-header"><div><span className="panel-kicker">آخرین مشاهدهٔ هر نماد در منبع</span><h3>اوراق منبع و آرشیو سررسیدشده</h3></div><span className="badge">{formatNumber(filtered.length)} ورقه</span></div><div className="bond-controls"><div className="period-tabs">{(["all", "treasury", "coupon"] as const).map((value) => <button key={value} aria-pressed={kind === value} className={kind === value ? "selected" : ""} onClick={() => setKind(value)}>{value === "all" ? "همه" : value === "treasury" ? "اخزا و سخاب" : "کوپنی"}</button>)}</div><label className="search-box bond-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی نماد یا عنوان" aria-label="جست‌وجوی اوراق" /></label></div><div className="bond-table-scroll" role="region" aria-label="جدول اوراق" tabIndex={0}><table className="bond-table"><thead><tr><th scope="col">نماد</th><th scope="col">نوع / وضعیت منبع</th><th scope="col">آخرین معامله</th><th scope="col">سررسید</th><th scope="col">قیمت ورقه</th><th scope="col">YTM</th><th scope="col">بازده ساده</th></tr></thead><tbody>{filtered.map((bond) => <tr key={bond.instrument_id}><th scope="row"><button className="bond-symbol-button" onClick={() => void showBondHistory(bond)}><strong>{bond.ticker}</strong><small>{bond.security_title}</small><span>نمایش تاریخچه TSETMC</span></button></th><td>{bond.bond_type === "treasury" ? bond.archived ? "بدون کوپن · آرشیو" : "بدون کوپن · منبع" : "کوپنی · منبع"}{qualityById.get(bond.instrument_id) !== "current" && " · نیازمند بررسی"}</td><td>{formatDate(bond.last_traded_date)}</td><td>{formatDate(bond.maturity_date)}</td><td>{formatNumber(bond.price)}</td><td className="bond-ytm">{formatNumber(bond.ytm, 2)}٪</td><td>{bond.simple_return === null ? "—" : `${formatNumber(bond.simple_return, 2)}٪`}</td></tr>)}</tbody></table>{!filtered.length && <div className="bond-chart-empty">نمادی با این جست‌وجو پیدا نشد.</div>}</div><p className="bond-table-note">نمادهای سررسیدشده هم در فهرست هستند. تاریخچه قیمت معامله و YTM برآوردی را با انتخاب نماد ببینید.</p></section>
    <details className="panel advanced-tools risk-toolbar"><summary>نمودارهای تکمیلی اوراق</summary><div className="bond-chart-grid">
      <section className="panel bond-chart-panel"><div className="panel-header"><div><span className="panel-kicker">بازده ساده</span><h3>بازده تا سررسید ساده</h3></div><span className="badge">درصد</span></div>{simpleReturns.length ? <Chart points={simpleReturns} name="بازده ساده تا سررسید" color={chartColors.accent} referenceLine={0} type="scatter" area={false} height={315} unit="٪" /> : <div className="bond-chart-empty">دادهٔ واجد شرایط در دسترس نیست.</div>}<p className="bond-chart-caption">فقط برای اوراقی نمایش داده می‌شود که منبع، بازده ساده‌شان را منتشر کرده باشد.</p></section>
      <section className="panel bond-chart-panel"><div className="panel-header"><div><span className="panel-kicker">اوراق کوپنی</span><h3>YTM اوراق اراد و شرکتی</h3></div><span className="badge">{formatNumber(usableCouponBonds.length)} نماد واجد شرایط</span></div>{couponCurve.length ? <Chart points={couponCurve} name="YTM اوراق کوپنی" color={chartColors.orange} type="scatter" area={false} height={315} unit="٪ سالانه" /> : <div className="bond-chart-empty">دادهٔ واجد شرایط در دسترس نیست.</div>}<p className="bond-chart-caption">هر نقطه نماینده یک نماد کوپنی است؛ نماد و تاریخ معامله در راهنمای نقطه مشخص‌اند.</p></section>
      <section className="panel bond-chart-panel bond-history-panel"><div className="panel-header"><div><span className="panel-kicker">تاریخچهٔ بازده اعلام‌شده</span><h3>YTM در تاریخ معاملهٔ هر نماد</h3></div><span className="badge">{formatNumber(history.length)} داده</span></div>{history.length ? <Chart points={history} name="YTM اعلام‌شده در تاریخ معامله" color={chartColors.secondary} area={false} height={240} unit="٪ سالانه" /> : <div className="bond-chart-empty">تاریخچه‌ای برای نمایش نیست.</div>}<p className="bond-chart-caption">هر مقدار به تاریخ آخرین معامله‌ای وصل است که فرابورس برای نماد اعلام کرده است.</p></section>
      <section className="panel bond-chart-panel bond-history-panel"><div className="panel-header"><div><span className="panel-kicker">آرشیو روزانه TSETMC</span><h3>میانگین تاریخی YTM برآوردی اخزا و سخاب</h3></div><span className="badge badge-accent">{formatNumber(estimatedHistory.length)} روز معامله</span></div>{estimatedHistory.length ? <Chart points={estimatedHistory} name="میانگین YTM برآوردی اخزا و سخاب" color={chartColors.positive} area={false} height={260} unit="٪ سالانه" /> : <div className="bond-chart-empty">آرشیو معاملات اخزا و سخاب هنوز وارد نشده است.</div>}<p className="bond-chart-caption">از قیمت پایانی روزهای دارای معامله محاسبه شده: ارزش اسمی ۱٬۰۰۰٬۰۰۰ ریال و بازده مرکب سالانه با مبنای ۳۶۵ روز. با YTM رسمی فرابورس یکی نیست.</p></section>
    </div></details>
  </>;
}

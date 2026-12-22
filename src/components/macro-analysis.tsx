"use client";

import { useEffect, useState } from "react";
import PairAnalysis from "./pair-analysis";
import ScenarioDesk from "./scenario-desk";
import { formatNumber, groups, periodPoints, riskIds, type Series } from "@/lib/data";
import { defaultChangeTransform, relationshipSeries, type ChangeTransform } from "@/lib/analytics";
import { useEvents } from "@/lib/use-events";
import ResearchCases from "./research-cases";
import type { AnalysisContext, ResearchCaseId } from "@/lib/app-route";

export type MacroAnalysisSubview = "cases" | "relationships" | "scenario";

const subviews: { id: MacroAnalysisSubview; label: string }[] = [
  { id: "cases", label: "تحلیل‌های آماده" },
  { id: "relationships", label: "روابط" },
  { id: "scenario", label: "سناریو" },
];

function GroupedSeriesOptions({ items }: { items: Series[] }) {
  return Object.entries(groups).map(([group, label]) => {
    const matching = items.filter((item) => item.group === group);
    return matching.length ? <optgroup key={group} label={label}>
      {matching.map((item) => <option key={item.id} value={item.id}>{item.shortTitle}</option>)}
    </optgroup> : null;
  });
}

export default function MacroAnalysis({
  series,
  initialSubview = "cases",
  caseId,
  range,
  snapshotAt,
  snapshotId,
  onOpenCase,
  onRangeChange,
  onOpenSeries,
  onToolChange,
  analysisContext,
  onContextChange,
}: {
  series: Series[];
  initialSubview?: MacroAnalysisSubview;
  caseId?: ResearchCaseId;
  range: 1 | 3 | 12 | null | undefined;
  snapshotAt: string | null;
  snapshotId: string | null;
  onOpenCase: (id?: ResearchCaseId) => void;
  onRangeChange: (range: 1 | 3 | 12 | null) => void;
  onOpenSeries: (id: string) => void;
  onToolChange: (subview: MacroAnalysisSubview) => void;
  analysisContext?: AnalysisContext;
  onContextChange?: (context: AnalysisContext) => void;
}) {
  const subview = initialSubview;
  const [months, setMonths] = useState<number | null>(analysisContext?.months === undefined ? 12 : analysisContext.months);
  const [windowSize, setWindowSize] = useState<number>(analysisContext?.windowSize ?? 60);
  const [displayMode, setDisplayMode] = useState<"synchronized" | "native">(analysisContext?.displayMode ?? "synchronized");
  const [regimeDriverId, setRegimeDriverId] = useState(analysisContext?.regimeDriverId ?? "usd-free");
  const [analysisPrimaryId, setAnalysisPrimaryId] = useState(analysisContext?.leftId ?? "tedpix");
  const [analysisComparisonId, setAnalysisComparisonId] = useState(analysisContext?.rightId ?? "usd-free");
  const [pairLeftId, setPairLeftId] = useState(analysisContext?.leftId ?? "usd-free");
  const [pairRightId, setPairRightId] = useState(analysisContext?.rightId ?? "tedpix");
  const [transformOverrides, setTransformOverrides] = useState<Record<string, ChangeTransform>>(() => {
    const initial: Record<string, ChangeTransform> = {};
    if (analysisContext?.leftId && analysisContext.leftTransform) initial[analysisContext.leftId] = analysisContext.leftTransform;
    if (analysisContext?.rightId && analysisContext.rightTransform) initial[analysisContext.rightId] = analysisContext.rightTransform;
    return initial;
  });
  const [scenarioMode, setScenarioMode] = useState<"one-period" | "persistent">(analysisContext?.scenarioMode ?? "one-period");
  const [scenarioPeriods, setScenarioPeriods] = useState(analysisContext?.scenarioPeriods ?? 6);
  const [shock, setShock] = useState(analysisContext?.shock ?? 5);
  const { events, error: eventsError } = useEvents();
  const windows = subview === "relationships" ? [12, 30, 60, 120] : [30, 60, 120];

  const scopedSeries = series.map((item) => ({
    ...item,
    points: periodPoints(item.points, months),
  }));
  const marketOptions = riskIds
    .map((id) => scopedSeries.find((item) => item.id === id))
    .filter((item): item is Series => Boolean(item?.points.length));
  const relationshipOptions = relationshipSeries(scopedSeries);
  const market = (id: string) => marketOptions.find((item) => item.id === id) ?? marketOptions[0];
  const pairable = (id: string) => relationshipOptions.find((item) => item.id === id) ?? relationshipOptions[0];
  const pairLeft = pairable(pairLeftId);
  const pairRight = relationshipOptions.find((item) => item.id === pairRightId && item.id !== pairLeft?.id)
    ?? relationshipOptions.find((item) => item.id !== pairLeft?.id);
  const scenarioTarget = market(analysisPrimaryId);
  const scenarioDriver = marketOptions.find((item) => item.id === analysisComparisonId && item.id !== scenarioTarget?.id)
    ?? marketOptions.find((item) => item.id !== scenarioTarget?.id);

  const leftOptions = subview === "relationships" ? relationshipOptions : marketOptions;
  const currentLeftId = subview === "relationships" ? pairLeft?.id : scenarioTarget?.id;
  const currentRightId = subview === "relationships" ? pairRight?.id : scenarioDriver?.id;
  const pairLeftTransform = pairLeft ? transformOverrides[pairLeft.id] ?? defaultChangeTransform(pairLeft.unit) : undefined;
  const pairRightTransform = pairRight ? transformOverrides[pairRight.id] ?? defaultChangeTransform(pairRight.unit) : undefined;
  const resolvedRegimeDriverId = market(regimeDriverId)?.id;
  const leftLabel = subview === "scenario" ? "شاخص هدف" : "سری اول";
  const rightLabel = subview === "scenario" ? "متغیر محرک" : "سری دوم";
  const updateLeft = (value: string) => {
    if (subview === "relationships") {
      setPairLeftId(value);
      if (riskIds.includes(value)) setAnalysisPrimaryId(value);
    } else {
      setAnalysisPrimaryId(value);
      if (riskIds.includes(pairLeftId)) setPairLeftId(value);
    }
  };
  const updateRight = (value: string) => {
    if (subview === "relationships") {
      setPairRightId(value);
      if (riskIds.includes(value)) setAnalysisComparisonId(value);
    } else {
      setAnalysisComparisonId(value);
      if (riskIds.includes(pairRightId)) setPairRightId(value);
    }
  };
  const updateTransform = (seriesId: string, value: ChangeTransform) => {
    setTransformOverrides((current) => ({ ...current, [seriesId]: value }));
  };

  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      months: months as AnalysisContext["months"],
      windowSize: windowSize as AnalysisContext["windowSize"],
      displayMode,
      leftId: currentLeftId,
      rightId: currentRightId,
      leftTransform: subview === "relationships" ? pairLeftTransform : undefined,
      rightTransform: subview === "relationships" ? pairRightTransform : undefined,
      regimeDriverId: resolvedRegimeDriverId,
      scenarioMode,
      scenarioPeriods,
      shock,
    });
  }, [currentLeftId, currentRightId, displayMode, months, onContextChange, pairLeftTransform, pairRightTransform, resolvedRegimeDriverId, scenarioMode, scenarioPeriods, shock, subview, windowSize]);

  return (
    <section className="macro-analysis" aria-label="تحلیل کلان">
      <nav className="macro-analysis-tabs" aria-label="بخش‌های تحلیل کلان">
        {subviews.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={subview === id} className={subview === id ? "selected" : ""} onClick={() => { onToolChange(id); if (id !== "relationships" && windowSize === 12) setWindowSize(30); }}>
            {label}
          </button>
        ))}
      </nav>

      {subview !== "cases" && <div className="page-intro compact macro-analysis-intro">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> تحلیل کلان</div>
          <h1>ابزارهای تحلیل کلان</h1>
          <p>{subview === "relationships" ? "دو شاخص را انتخاب کنید و رابطهٔ تغییرات آن‌ها را در گذشته بررسی کنید." : "با انتخاب شاخص‌ها و مقدار تغییر، حساسیت تاریخی آن‌ها را بررسی کنید."}</p>
        </div>
      </div>}

      {subview === "cases" && <ResearchCases
        series={series}
        snapshotAt={snapshotAt}
        snapshotId={snapshotId}
        caseId={caseId}
        range={range}
        onOpenCase={onOpenCase}
        onRangeChange={onRangeChange}
        onOpenSeries={onOpenSeries}
      />}

      {subview !== "cases" && <div className="panel macro-analysis-controls">
        <div className="macro-control-period">
          <span className="macro-control-label">بازهٔ زمانی</span>
          <div className="period-tabs" aria-label="دورهٔ تحلیل">
            {([1, 3, 12, null] as const).map((value) => (
              <button key={String(value)} type="button" aria-pressed={months === value} className={months === value ? "selected" : ""} onClick={() => setMonths(value)}>
                {value === null ? "کل تاریخچه" : `${formatNumber(value)} ماه`}
              </button>
            ))}
          </div>
        </div>
        <div><label htmlFor="macro-primary">{leftLabel}</label><div className="select-wrap"><select id="macro-primary" value={currentLeftId ?? ""} onChange={(event) => updateLeft(event.target.value)}><GroupedSeriesOptions items={leftOptions} /></select></div></div>
        <div><label htmlFor="macro-secondary">{rightLabel}</label><div className="select-wrap"><select id="macro-secondary" value={currentRightId ?? ""} onChange={(event) => updateRight(event.target.value)}><GroupedSeriesOptions items={leftOptions.filter((item) => item.id !== currentLeftId)} /></select></div></div>
        <div className="macro-window-control"><span className="macro-control-label">{subview === "relationships" ? "پنجرهٔ همبستگی" : "پنجرهٔ محاسبه"}</span><div className="period-tabs" aria-label="پنجرهٔ محاسبه">{windows.map((value) => <button key={value} type="button" aria-pressed={windowSize === value} className={windowSize === value ? "selected" : ""} onClick={() => setWindowSize(value)}>{formatNumber(value)}</button>)}</div></div>
        {subview === "relationships" && (
          <>
            <div><label htmlFor="macro-regime-driver">شاخص سنجش نوسان</label><div className="select-wrap"><select id="macro-regime-driver" value={market(regimeDriverId)?.id ?? ""} onChange={(event) => setRegimeDriverId(event.target.value)}>{marketOptions.map((item) => <option key={item.id} value={item.id}>{item.shortTitle}</option>)}</select></div></div>
            <div className="macro-frequency-control">
              <span className="macro-control-label">تاریخ نمودار</span>
              <div className="period-tabs" aria-label="نمای تاریخ نمودار">
                <button type="button" aria-pressed={displayMode === "synchronized"} className={displayMode === "synchronized" ? "selected" : ""} onClick={() => setDisplayMode("synchronized")}>هم‌زمان</button>
                <button type="button" aria-pressed={displayMode === "native"} className={displayMode === "native" ? "selected" : ""} onClick={() => setDisplayMode("native")}>تاریخ‌های اصلی</button>
              </div>
            </div>
          </>
        )}
      </div>}

      {subview === "relationships" && pairLeft && pairRight && (
        <PairAnalysis
          series={scopedSeries}
          leftId={pairLeft.id}
          rightId={pairRight.id}
          onLeftChange={updateLeft}
          onRightChange={updateRight}
          windowSize={windowSize}
          onWindowChange={setWindowSize}
          displayMode={displayMode}
          leftTransform={pairLeftTransform}
          rightTransform={pairRightTransform}
          onTransformChange={updateTransform}
          events={events}
          eventsError={eventsError}
          regimeDriverId={market(regimeDriverId)?.id ?? "usd-free"}
          showIntro={false}
          showControls={false}
        />
      )}
      {subview === "scenario" && scenarioTarget && scenarioDriver && (
        <ScenarioDesk
          series={scopedSeries}
          targetId={scenarioTarget.id}
          onTargetChange={updateLeft}
          driverId={scenarioDriver.id}
          onDriverChange={updateRight}
          windowSize={windowSize}
          onWindowChange={setWindowSize}
          shock={shock}
          onShockChange={setShock}
          mode={scenarioMode}
          onModeChange={setScenarioMode}
          periods={scenarioPeriods}
          onPeriodsChange={setScenarioPeriods}
          showIntro={false}
          showControls={false}
        />
      )}
    </section>
  );
}

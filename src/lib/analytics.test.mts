import assert from "node:assert/strict";
import test from "node:test";
import * as analytics from "./analytics.ts";
import type { Point } from "./data.ts";

test("relationship choices include populated money series and omit empty series", () => {
  const series = [
    { id: "liquidity", group: "money", points: [{ date: "2026-03-20", value: 100 }] },
    { id: "cpi-ir-cbi", group: "prices", points: [{ date: "2026-03-20", value: 120 }] },
    { id: "base-money", group: "money", points: [] },
  ] as const;
  assert.deepEqual(analytics.relationshipSeries(series).map((item) => item.id), ["liquidity", "cpi-ir-cbi"]);
});

test("quarterly macro returns anchor monthly inflation without carrying repeated values into the sample", () => {
  const quarterly = [
    { date: "2025-06-21", value: 100 },
    { date: "2025-09-22", value: 110 },
    { date: "2025-12-21", value: 121 },
    { date: "2026-03-20", value: 133.1 },
  ];
  const monthlyCpi = [
    { date: "2025-06-21", value: 100 },
    { date: "2025-07-22", value: 103 },
    { date: "2025-08-22", value: 106 },
    { date: "2025-09-22", value: 110 },
    { date: "2025-10-22", value: 114 },
    { date: "2025-11-21", value: 117 },
    { date: "2025-12-21", value: 121 },
    { date: "2026-01-21", value: 125 },
    { date: "2026-02-20", value: 129 },
    { date: "2026-03-20", value: 133.1 },
  ];
  const paired = analytics.alignedReturns(quarterly, monthlyCpi, "quarterly", "monthly");
  assert.equal(paired.length, 3);
  assert.deepEqual(paired.map((item) => item.date), ["2025-09-22", "2025-12-21", "2026-03-20"]);
  assert.ok(paired.every((item) => Math.abs(item.left - item.right) < 1e-10));
});

test("series use level growth by default except quoted percentage rates", () => {
  assert.equal(typeof analytics.defaultChangeTransform, "function");
  assert.equal(analytics.defaultChangeTransform("درصد سالانه"), "difference");
  assert.equal(analytics.defaultChangeTransform("هزار میلیارد ریال"), "log-growth");
});

test("aligned changes keep percentage-rate changes in points and CPI index growth in percent", () => {
  const rates: Point[] = [
    { date: "2026-06-21", value: 20 },
    { date: "2026-09-22", value: 21 },
    { date: "2026-12-21", value: 20.5 },
  ];
  const cpi: Point[] = [
    { date: "2026-06-21", value: 100 },
    { date: "2026-09-22", value: 102 },
    { date: "2026-12-21", value: 105 },
  ];
  const paired = analytics.alignedChanges(rates, cpi, "quarterly", "quarterly", "difference", "log-growth");
  assert.equal(paired.length, 2);
  assert.equal(paired[0].left, 1);
  assert.equal(paired[1].left, -0.5);
  assert.ok(Math.abs(paired[0].right - Math.log(1.02) * 100) < 1e-12);
});

test("lag profile uses the first series as the leading variable and reports shrinking samples", () => {
  const leading = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8];
  const response = [0, ...leading.slice(0, -1)];
  const paired = leading.map((left, index) => ({
    date: `2026-${String(index + 1).padStart(2, "0")}-01`, left, right: response[index],
  }));
  const profile = analytics.laggedCorrelationProfile(paired, 3, 10);
  assert.deepEqual(profile.map((item) => item.count), [12, 11, 10, 9]);
  assert.ok(Math.abs(profile[1].value! - 1) < 1e-12);
  assert.equal(profile[3].value, null);
});

test("subperiod correlations split chronologically and expose the effective sample dates", () => {
  const paired = [
    { date: "2026-01-01", left: 1, right: 2 },
    { date: "2026-01-02", left: 2, right: 4 },
    { date: "2026-01-03", left: 3, right: 4 },
    { date: "2026-01-04", left: 4, right: 2 },
    { date: "2026-01-05", left: 5, right: 0 },
  ];

  assert.deepEqual(analytics.splitCorrelationBySubperiod(paired, 2), [
    { period: "first", startDate: "2026-01-01", endDate: "2026-01-02", count: 2, correlation: 1 },
    { period: "second", startDate: "2026-01-03", endDate: "2026-01-05", count: 3, correlation: -1 },
  ]);
});

test("subperiod correlations suppress sparse coefficients and validate the minimum sample", () => {
  assert.deepEqual(analytics.splitCorrelationBySubperiod([
    { date: "2026-01-01", left: 1, right: 3 },
    { date: "2026-01-02", left: 2, right: 4 },
    { date: "2026-01-03", left: 3, right: 5 },
  ]), [
    { period: "first", startDate: "2026-01-01", endDate: "2026-01-01", count: 1, correlation: null },
    { period: "second", startDate: "2026-01-02", endDate: "2026-01-03", count: 2, correlation: null },
  ]);
  assert.throws(() => analytics.splitCorrelationBySubperiod([], 1), RangeError);
});

test("mixed-frequency chart points carry the last observation and preserve its source date", () => {
  const points: Point[] = [
    { date: "2026-01-31", value: 100 },
    { date: "2026-02-28", value: 110 },
  ];
  const daily = ["2026-01-31", "2026-02-01", "2026-02-28"];
  assert.equal(typeof analytics.toDailyStep, "function", "daily step alignment is not implemented");
  assert.deepEqual(analytics.toDailyStep(points, daily), [
    { date: "2026-01-31", value: 100, sourceDate: "2026-01-31" },
    { date: "2026-02-01", value: 100, sourceDate: "2026-01-31" },
    { date: "2026-02-28", value: 110, sourceDate: "2026-02-28" },
  ]);
});

test("mixed-frequency correlation samples the daily series at monthly observations", () => {
  const monthly: Point[] = [
    { date: "2026-01-31", value: 100 },
    { date: "2026-02-28", value: 110 },
    { date: "2026-03-31", value: 121 },
    { date: "2026-04-30", value: 133.1 },
  ];
  const daily: Point[] = [
    { date: "2026-01-30", value: 100 },
    { date: "2026-02-27", value: 110 },
    { date: "2026-03-30", value: 121 },
    { date: "2026-04-29", value: 133.1 },
  ];
  const result = analytics.rollingCorrelation(monthly, daily, 3, "monthly", "daily");
  assert.equal(result.length, 3);
  assert.ok(Math.abs(result.at(-1)!.value - 1) < 1e-12);
});

test("weekly OMO observations anchor mixed-frequency correlation", () => {
  const weekly: Point[] = [
    { date: "2026-06-01", value: 100 },
    { date: "2026-06-08", value: 110 },
    { date: "2026-06-15", value: 121 },
    { date: "2026-06-22", value: 133.1 },
  ];
  const daily: Point[] = [
    { date: "2026-05-31", value: 90 },
    { date: "2026-06-01", value: 100 },
    { date: "2026-06-07", value: 110 },
    { date: "2026-06-08", value: 110 },
    { date: "2026-06-14", value: 121 },
    { date: "2026-06-15", value: 121 },
    { date: "2026-06-21", value: 133.1 },
    { date: "2026-06-22", value: 133.1 },
  ];
  const result = analytics.rollingCorrelation(weekly, daily, 3, "weekly", "daily");
  assert.equal(result.length, 3);
  assert.ok(Math.abs(result.at(-1)!.value - 1) < 1e-12);
});

function pricesFromLogReturns(changes: number[]): Point[] {
  let value = 100;
  return [
    { date: "2026-01-01", value },
    ...changes.map((change, index) => {
      value *= Math.exp(change / 100);
      return { date: `2026-01-${String(index + 2).padStart(2, "0")}`, value };
    }),
  ];
}

test("rolling risk reports per-observation volatility, downside semideviation, historical VaR and ES", () => {
  assert.equal(typeof analytics.rollingRisk, "function", "rolling risk measures are not implemented");
  const result = analytics.rollingRisk(pricesFromLogReturns([2, -1, -3, 4]), 4, 0.25);
  const latest = result.at(-1)!;

  assert.equal(latest.sampleCount, 4);
  assert.equal(latest.tailSampleCount, 1);
  assert.ok(Math.abs(latest.realizedVolatilityPct! - Math.sqrt(29 / 3)) < 1e-10);
  assert.ok(Math.abs(latest.downsideSemideviationPct! - Math.sqrt(2.5)) < 1e-10);
  assert.ok(Math.abs(latest.historicalVaRPct! - 1.5) < 1e-10);
  assert.ok(Math.abs(latest.expectedShortfallPct! - 3) < 1e-10);
  assert.equal(latest.unit, "% per observation");
});

test("pilot tail-risk display requires at least five integer tail observations", () => {
  assert.equal(analytics.hasAdequateRiskTailSample(null), false);
  assert.equal(analytics.hasAdequateRiskTailSample(undefined), false);
  assert.equal(analytics.hasAdequateRiskTailSample(4), false);
  assert.equal(analytics.hasAdequateRiskTailSample(5), true);
  assert.equal(analytics.hasAdequateRiskTailSample(5.5), false);
});

test("scenario impact is the difference between simple returns at the selected and zero shocks", () => {
  const model = { alpha: 7, beta: 1.4, rSquared: 0.5, residualSigma: 1, count: 60, minShock: -20, maxShock: 20, start: "2026-01-01", end: "2026-03-01" };
  const result = analytics.scenarioEstimate(model, 10)!;
  const zero = analytics.scenarioEstimate(model, 0)!;
  assert.ok(Math.abs(result.impact - (result.value - zero.value)) < 1e-12);
  assert.equal(zero.impact, 0);
});

test("scatter charts preserve distinct securities with the same maturity", () => {
  const points = analytics.scatterChartData([
    { date: "2027-01-01", value: 30, symbol: "A" },
    { date: "2027-01-01", value: 35, symbol: "B" },
    { date: "2027-02-01", value: NaN, symbol: "invalid" },
  ]);
  assert.deepEqual(points, [
    { value: [Date.parse("2027-01-01T00:00:00Z"), 30], pointDate: "2027-01-01", pointLabel: "A" },
    { value: [Date.parse("2027-01-01T00:00:00Z"), 35], pointDate: "2027-01-01", pointLabel: "B" },
  ]);
  const times = analytics.scatterChartData([{ date: "2027-01-01", value: 1 }, { date: "2027-01-11", value: 2 }, { date: "2027-02-10", value: 3 }]);
  assert.equal(times[2].value[0] - times[1].value[0], 3 * (times[1].value[0] - times[0].value[0]));
});

test("each risk history point independently enforces the pilot tail threshold", () => {
  const point = analytics.rollingRisk(pricesFromLogReturns([1, -1, 2, -3]), 4).at(-1)!;
  const insufficient = { ...point, tailSampleCount: 4 };
  const sufficient = { ...point, tailSampleCount: 5 };
  for (const measure of ["historicalVaRPct", "expectedShortfallPct"] as const) {
    assert.ok(Number.isNaN(analytics.riskHistoryDisplayValue(insufficient, measure)));
    assert.equal(analytics.riskHistoryDisplayValue(sufficient, measure), point[measure]);
  }
  assert.equal(analytics.riskHistoryDisplayValue(insufficient, "realizedVolatilityPct"), point.realizedVolatilityPct);
});

test("rolling risk returns null until a complete finite window exists", () => {
  const short = analytics.rollingRisk(pricesFromLogReturns([1, -1]), 3);
  assert.equal(short.at(-1)!.sampleCount, 2);
  assert.equal(short.at(-1)!.realizedVolatilityPct, null);
  assert.equal(short.at(-1)!.historicalVaRPct, null);

  const withGap = analytics.rollingRisk([
    { date: "2026-01-01", value: 100 },
    { date: "2026-01-02", value: 101 },
    { date: "2026-01-03", value: 0 },
    { date: "2026-01-04", value: 103 },
    { date: "2026-01-05", value: 104 },
    { date: "2026-01-06", value: 105 },
  ], 2);
  assert.equal(withGap[2].sampleCount, 0);
  assert.equal(withGap[2].realizedVolatilityPct, null);
  assert.equal(withGap.at(-1)!.sampleCount, 2);
  assert.ok(Number.isFinite(withGap.at(-1)!.realizedVolatilityPct));
});

test("flat and monthly series stay unannualized per observation", () => {
  const flat = analytics.rollingRisk([
    { date: "2026-01-01", value: 100 },
    { date: "2026-02-01", value: 100 },
    { date: "2026-03-01", value: 100 },
  ], 2);
  const latest = flat.at(-1)!;
  assert.equal(latest.realizedVolatilityPct, 0);
  assert.equal(latest.downsideSemideviationPct, 0);
  assert.equal(latest.historicalVaRPct, 0);
  assert.equal(latest.expectedShortfallPct, 0);
  assert.throws(() => analytics.rollingRisk([], 1), RangeError);
  assert.throws(() => analytics.rollingRisk([], 3, 0), RangeError);
});

test("drawdown spells report peak-to-trough depth, duration and recovery", () => {
  assert.equal(typeof analytics.drawdownSpells, "function", "drawdown spell metrics are not implemented");
  const result = analytics.drawdownSpells([
    { date: "2026-01-01", value: 100 },
    { date: "2026-01-02", value: 110 },
    { date: "2026-01-03", value: 100 },
    { date: "2026-01-04", value: 80 },
    { date: "2026-01-05", value: 100 },
    { date: "2026-01-06", value: 110 },
    { date: "2026-01-07", value: 100 },
    { date: "2026-01-08", value: 90 },
  ]);

  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    peakDate: "2026-01-02",
    troughDate: "2026-01-04",
    recoveryDate: "2026-01-06",
    depthPct: (80 / 110 - 1) * 100,
    durationObservations: 4,
    recoveryObservations: 2,
    status: "recovered",
  });
  assert.equal(result[1].status, "ongoing");
  assert.equal(result[1].recoveryDate, null);
  assert.equal(result[1].durationObservations, 2);
  assert.equal(result[1].recoveryObservations, null);
});

test("invalid price gaps censor an active drawdown instead of implying recovery", () => {
  const result = analytics.drawdownSpells([
    { date: "2026-01-01", value: 100 },
    { date: "2026-01-02", value: 90 },
    { date: "2026-01-03", value: 80 },
    { date: "2026-01-04", value: Number.NaN },
    { date: "2026-01-05", value: 82 },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].status, "censored");
  assert.equal(result[0].recoveryDate, null);
  assert.equal(result[0].durationObservations, 2);
});

test("volatility regimes use only prior trailing volatility and classify sensitivity thresholds", () => {
  const prices = pricesFromLogReturns([2, -1, -3, 4, 2, 0.5, -2]);
  const rolling = analytics.rollingRisk(prices, 2).filter((point) => point.realizedVolatilityPct !== null);
  const regimes = analytics.rollingVolatilityRegimes(prices, 2, 1, 1.5);

  assert.equal(regimes.length, rolling.length - 1);
  assert.equal(regimes[0].date, rolling[1].date);
  assert.equal(regimes[0].baselinePct, rolling[0].realizedVolatilityPct);
  assert.equal(regimes[0].thresholdPct, rolling[0].realizedVolatilityPct! * 1.5);
  assert.deepEqual(regimes.map((point) => point.state), ["normal", "high", "normal", "normal", "high"]);
  assert.deepEqual(
    analytics.rollingVolatilityRegimes(prices, 2, 1, 1).map((point) => point.state),
    ["normal", "high", "normal", "normal", "high"],
  );
  assert.deepEqual(analytics.rollingVolatilityRegimes(prices, 2, 1, 0.6).map((point) => point.state), ["high", "high", "normal", "high", "high"]);
});

test("repeated shock paths compound the same one-period input without inventing a response", () => {
  const path = analytics.repeatedShockPath(5, 3);

  assert.deepEqual(path.map((point) => point.period), [1, 2, 3]);
  assert.ok(Math.abs(path[0].indexValue - 105) < 1e-10);
  assert.ok(Math.abs(path[1].indexValue - 110.25) < 1e-10);
  assert.ok(Math.abs(path[2].cumulativeChangePct - 15.7625) < 1e-10);
  assert.deepEqual(analytics.repeatedShockPath(0, 2).map((point) => point.indexValue), [100, 100]);
  assert.deepEqual(analytics.repeatedShockPath(-5, 2).map((point) => point.indexValue), [95, 90.25]);
  assert.deepEqual(analytics.repeatedShockPath(-100, 2), []);
  assert.deepEqual(analytics.repeatedShockPath(5, 0), []);
  assert.deepEqual(analytics.repeatedShockPath(Number.NaN, 2), []);
});

test("volatility regimes need measurable finite history and validate their windows", () => {
  const flat: Point[] = [
    { date: "2026-01-01", value: 100 },
    { date: "2026-01-02", value: 100 },
    { date: "2026-01-03", value: 100 },
    { date: "2026-01-04", value: 100 },
  ];
  assert.deepEqual(analytics.rollingVolatilityRegimes(flat, 2, 1, 1.5), []);
  assert.throws(() => analytics.rollingVolatilityRegimes(flat, 1), RangeError);
  assert.throws(() => analytics.rollingVolatilityRegimes(flat, 2, 0), RangeError);
  assert.throws(() => analytics.rollingVolatilityRegimes(flat, 2, 1, 0), RangeError);
});

test("conditional correlations use the latest known regime and report sparse coverage", () => {
  const result = analytics.conditionalCorrelationByVolatilityRegime(
    [
      { date: "2026-01-02", left: 1, right: 1 },
      { date: "2026-01-03", left: 2, right: 2 },
      { date: "2026-01-04", left: 3, right: -3 },
      { date: "2026-01-05", left: 4, right: -4 },
    ],
    [
      { date: "2026-01-01", value: 10, baselinePct: 5, thresholdPct: 7.5, multiplier: 1.5, state: "normal" },
      { date: "2026-01-04", value: 9, baselinePct: 5, thresholdPct: 7.5, multiplier: 1.5, state: "high" },
    ],
  );
  assert.deepEqual(result, [
    { state: "normal", count: 2, correlation: 1 },
    { state: "high", count: 2, correlation: -1 },
  ]);

  const stale = analytics.conditionalCorrelationByVolatilityRegime(
    [{ date: "2026-01-20", left: 1, right: 1 }],
    [{ date: "2026-01-01", value: 10, baselinePct: 5, thresholdPct: 7.5, multiplier: 1.5, state: "normal" }],
    7,
  );
  assert.deepEqual(stale, [
    { state: "normal", count: 0, correlation: null },
    { state: "high", count: 0, correlation: null },
  ]);
});

test("event annotations align to the next observed date and omit events outside the chart", () => {
  const aligned = analytics.alignEventAnnotations(
    [
      { id: 1, title: "جلسه سیاستی", date: "2026-01-03", category: "policy", source: "https://example.test/source" },
      { id: 2, title: "پیش از بازه", date: "2025-12-31", category: "policy", source: null },
      { id: 3, title: "پس از بازه", date: "2026-01-09", category: "policy", source: null },
    ],
    ["2026-01-02", "2026-01-05", "2026-01-08"],
  );
  assert.deepEqual(aligned, [{
    id: 1,
    title: "جلسه سیاستی",
    date: "2026-01-03",
    chartDate: "2026-01-05",
    category: "policy",
    source: "https://example.test/source",
  }]);
  assert.deepEqual(analytics.alignEventAnnotations([], []), []);
});

test("rolling anomalies use only the trailing sample and label the result as descriptive", () => {
  const points = Array.from({ length: 12 }, (_, index) => ({
    date: `2026-01-${String(index + 1).padStart(2, "0")}`,
    value: index === 10 ? 12 : 1,
  }));
  const anomalies = analytics.rollingAnomalies(points, 5, 3);
  assert.equal(anomalies.length, 1);
  assert.equal(anomalies[0].date, "2026-01-11");
  assert.equal(anomalies[0].direction, "high");
  assert.equal(anomalies[0].method, "rolling-mad");
  assert.match(anomalies[0].title, /ناهنجاری آماری/);
  assert.deepEqual(analytics.rollingAnomalies(points.slice(0, 4), 5), []);
  assert.equal(analytics.alignAnomalyAnnotations(anomalies, ["2026-01-10", "2026-01-12"])[0].chartDate, "2026-01-12");
});

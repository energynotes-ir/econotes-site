import type { Point } from "./data";
import type { Frequency } from "./data";

export type PairedReturn = { date: string; left: number; right: number };
export type ChangeTransform = "log-growth" | "difference";
export type PairedChange = { date: string; left: number; right: number };
export type LaggedCorrelation = { lag: number; count: number; value: number | null };
export type SubperiodCorrelation = {
  period: "first" | "second";
  startDate: string | null;
  endDate: string | null;
  count: number;
  correlation: number | null;
};

export function relationshipSeries<T extends { points: readonly Point[] }>(series: readonly T[]): T[] {
  return series.filter((item) => item.points.length > 0);
}

export function variance(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
}

export function rollingVariance(points: Point[], window: number, differences = false): Point[] {
  const values = differences ? points.slice(1).map((p, i) => ({ date: p.date, value: p.value - points[i].value })) : points;
  return values.map((p, i) => {
    const sample = values.slice(Math.max(0, i - window + 1), i + 1).map((x) => x.value);
    return { date: p.date, value: sample.length >= window ? variance(sample)! : NaN };
  });
}

export function returns(points: Point[]): Point[] {
  return points.slice(1).map((p, i) => ({ date: p.date, value: p.value > 0 && points[i].value > 0 ? Math.log(p.value / points[i].value) * 100 : NaN }));
}

function atOrBefore(points: Point[], date: string): Point | undefined {
  let low = 0;
  let high = points.length - 1;
  let match = -1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (points[mid].date <= date) {
      match = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return match >= 0 ? points[match] : undefined;
}

export function toDailyStep(points: Point[], dates: string[]): Point[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  let index = -1;
  return dates.flatMap((date) => {
    while (index + 1 < sorted.length && sorted[index + 1].date <= date) index += 1;
    const point = sorted[index];
    if (!point) return [];
    return [{
      date,
      value: point.value,
      ...(point.symbol ? { symbol: point.symbol } : {}),
      sourceDate: point.date,
    }];
  });
}

function frequencyRank(frequency: Frequency) {
  return frequency === "quarterly" ? 3 : frequency === "monthly" ? 2 : frequency === "weekly" ? 1 : 0;
}

export function alignedReturns(
  a: Point[], b: Point[], frequencyA: Frequency = "daily", frequencyB: Frequency = "daily",
): PairedReturn[] {
  const left = [...a].sort((x, y) => x.date.localeCompare(y.date));
  const right = [...b].sort((x, y) => x.date.localeCompare(y.date));
  if (!left.length || !right.length) return [];

  let anchors: Point[];
  if (frequencyA === "daily" && frequencyB === "daily") {
    const rightDates = new Set(right.map((point) => point.date));
    anchors = left.filter((point) => rightDates.has(point.date));
  } else if (frequencyRank(frequencyA) === frequencyRank(frequencyB)) {
    anchors = left.length <= right.length ? left : right;
  } else {
    anchors = frequencyRank(frequencyA) > frequencyRank(frequencyB) ? left : right;
  }

  const pairs: PairedReturn[] = [];
  for (let i = 1; i < anchors.length; i += 1) {
    const previousDate = anchors[i - 1].date;
    const date = anchors[i].date;
    const aPrevious = atOrBefore(left, previousDate);
    const aCurrent = atOrBefore(left, date);
    const bPrevious = atOrBefore(right, previousDate);
    const bCurrent = atOrBefore(right, date);
    if (!aPrevious || !aCurrent || !bPrevious || !bCurrent || aPrevious.date === aCurrent.date || bPrevious.date === bCurrent.date) continue;
    if ((frequencyA === "daily" && Date.parse(date) - Date.parse(aCurrent.date) > 7 * 86_400_000) ||
        (frequencyB === "daily" && Date.parse(date) - Date.parse(bCurrent.date) > 7 * 86_400_000)) continue;
    const a0 = aPrevious.value;
    const a1 = aCurrent.value;
    const b0 = bPrevious.value;
    const b1 = bCurrent.value;
    if (!a0 || !a1 || !b0 || !b1 || a0 <= 0 || a1 <= 0 || b0 <= 0 || b1 <= 0) continue;
    pairs.push({ date, left: Math.log(a1 / a0) * 100, right: Math.log(b1 / b0) * 100 });
  }
  return pairs;
}

export function defaultChangeTransform(unit: string): ChangeTransform {
  return /%|درصد/.test(unit) ? "difference" : "log-growth";
}

function changeBetween(previous: Point, current: Point, transform: ChangeTransform): number {
  if (!Number.isFinite(previous.value) || !Number.isFinite(current.value)) return NaN;
  if (transform === "difference") return current.value - previous.value;
  if (previous.value <= 0 || current.value <= 0) return NaN;
  return Math.log(current.value / previous.value) * 100;
}

/** Align native-frequency changes without carrying repeated chart values into estimation. */
export function alignedChanges(
  a: Point[],
  b: Point[],
  frequencyA: Frequency,
  frequencyB: Frequency,
  transformA: ChangeTransform,
  transformB: ChangeTransform,
): PairedChange[] {
  const left = [...a].sort((x, y) => x.date.localeCompare(y.date));
  const right = [...b].sort((x, y) => x.date.localeCompare(y.date));
  if (!left.length || !right.length) return [];

  let anchors: Point[];
  if (frequencyA === "daily" && frequencyB === "daily") {
    const rightDates = new Set(right.map((point) => point.date));
    anchors = left.filter((point) => rightDates.has(point.date));
  } else if (frequencyRank(frequencyA) === frequencyRank(frequencyB)) {
    anchors = left.length <= right.length ? left : right;
  } else {
    anchors = frequencyRank(frequencyA) > frequencyRank(frequencyB) ? left : right;
  }

  const paired: PairedChange[] = [];
  for (let index = 1; index < anchors.length; index += 1) {
    const previousDate = anchors[index - 1].date;
    const date = anchors[index].date;
    const aPrevious = atOrBefore(left, previousDate);
    const aCurrent = atOrBefore(left, date);
    const bPrevious = atOrBefore(right, previousDate);
    const bCurrent = atOrBefore(right, date);
    if (!aPrevious || !aCurrent || !bPrevious || !bCurrent ||
        aPrevious.date === aCurrent.date || bPrevious.date === bCurrent.date) continue;
    if ((frequencyA === "daily" && Date.parse(date) - Date.parse(aCurrent.date) > 7 * 86_400_000) ||
        (frequencyB === "daily" && Date.parse(date) - Date.parse(bCurrent.date) > 7 * 86_400_000)) continue;
    const changeA = changeBetween(aPrevious, aCurrent, transformA);
    const changeB = changeBetween(bPrevious, bCurrent, transformB);
    if (!Number.isFinite(changeA) || !Number.isFinite(changeB)) continue;
    paired.push({ date, left: changeA, right: changeB });
  }
  return paired;
}

export function correlation(left: number[], right: number[]): number | null {
  if (left.length < 2 || left.length !== right.length) return null;
  const meanLeft = left.reduce((sum, value) => sum + value, 0) / left.length;
  const meanRight = right.reduce((sum, value) => sum + value, 0) / right.length;
  const covariance = left.reduce((sum, value, index) => sum + (value - meanLeft) * (right[index] - meanRight), 0);
  const varianceLeft = left.reduce((sum, value) => sum + (value - meanLeft) ** 2, 0);
  const varianceRight = right.reduce((sum, value) => sum + (value - meanRight) ** 2, 0);
  const denominator = Math.sqrt(varianceLeft * varianceRight);
  return denominator ? covariance / denominator : null;
}

/** Descriptive lead/lag correlations; a positive lag means left precedes right. */
export function laggedCorrelationProfile(
  paired: PairedChange[],
  maxLag = 4,
  minimumSamples = 10,
): LaggedCorrelation[] {
  if (!Number.isInteger(maxLag) || maxLag < 0) throw new RangeError("maxLag must be a non-negative integer");
  if (!Number.isInteger(minimumSamples) || minimumSamples < 3) {
    throw new RangeError("minimumSamples must be an integer of at least 3");
  }
  return Array.from({ length: maxLag + 1 }, (_, lag) => {
    const count = Math.max(0, paired.length - lag);
    const left = paired.slice(0, count).map((point) => point.left);
    const right = paired.slice(lag).map((point) => point.right);
    return {
      lag,
      count,
      value: count >= minimumSamples ? correlation(left, right) : null,
    };
  });
}

/** Descriptive correlation in two chronological halves; this is not a break test. */
export function splitCorrelationBySubperiod(
  paired: PairedChange[],
  minimumSamples = 30,
): SubperiodCorrelation[] {
  if (!Number.isInteger(minimumSamples) || minimumSamples < 2) {
    throw new RangeError("minimumSamples must be an integer of at least 2");
  }
  const ordered = [...paired].sort((a, b) => a.date.localeCompare(b.date));
  const midpoint = Math.floor(ordered.length / 2);
  const segments: { period: SubperiodCorrelation["period"]; points: PairedChange[] }[] = [
    { period: "first", points: ordered.slice(0, midpoint) },
    { period: "second", points: ordered.slice(midpoint) },
  ];
  return segments.map(({ period, points }) => ({
    period,
    startDate: points[0]?.date ?? null,
    endDate: points.at(-1)?.date ?? null,
    count: points.length,
    correlation: points.length >= minimumSamples
      ? correlation(points.map((point) => point.left), points.map((point) => point.right))
      : null,
  }));
}

export function rollingCorrelationFromPairs(paired: PairedChange[], window: number): Point[] {
  if (!Number.isInteger(window) || window < 2) throw new RangeError("window must be an integer of at least 2");
  return paired.map((point, index) => {
    const sample = paired.slice(Math.max(0, index - window + 1), index + 1);
    return {
      date: point.date,
      value: sample.length < window
        ? NaN
        : correlation(sample.map((row) => row.left), sample.map((row) => row.right)) ?? NaN,
    };
  });
}

export function rollingCorrelation(
  a: Point[], b: Point[], window: number, frequencyA: Frequency = "daily", frequencyB: Frequency = "daily",
): Point[] {
  const aligned = alignedReturns(a, b, frequencyA, frequencyB);
  return rollingCorrelationFromPairs(aligned, window);
}

export function drawdowns(points: Point[]): Point[] {
  let peak = -Infinity;
  return points.map((point) => {
    if (!Number.isFinite(point.value) || point.value <= 0) return { date: point.date, value: NaN };
    peak = Math.max(peak, point.value);
    return { date: point.date, value: (point.value / peak - 1) * 100 };
  });
}

export type RollingRiskPoint = Point & {
  sampleCount: number;
  tailSampleCount: number | null;
  unit: "% per observation";
  realizedVolatilityPct: number | null;
  downsideSemideviationPct: number | null;
  historicalVaRPct: number | null;
  expectedShortfallPct: number | null;
};

export const MIN_RISK_TAIL_SAMPLE_COUNT = 5;

export function scatterChartData(points: Point[]) {
  return points.filter((point) => Number.isFinite(point.value) && Number.isFinite(Date.parse(`${point.date}T00:00:00Z`))).map((point) => ({
    value: [Date.parse(`${point.date}T00:00:00Z`), point.value] as [number, number],
    pointDate: point.date,
    pointLabel: point.symbol ?? "",
  }));
}

/** Tail-loss measures are suitable for the pilot display only when at least five returns support the estimate. */
export function hasAdequateRiskTailSample(tailSampleCount: number | null | undefined): boolean {
  return tailSampleCount !== null && tailSampleCount !== undefined &&
    Number.isInteger(tailSampleCount) && tailSampleCount >= MIN_RISK_TAIL_SAMPLE_COUNT;
}

export function riskHistoryDisplayValue(
  point: RollingRiskPoint,
  measure: "realizedVolatilityPct" | "downsideSemideviationPct" | "historicalVaRPct" | "expectedShortfallPct",
): number {
  if ((measure === "historicalVaRPct" || measure === "expectedShortfallPct") && !hasAdequateRiskTailSample(point.tailSampleCount)) return NaN;
  return point[measure] ?? NaN;
}

/** Historical rolling risk of one series' observed log returns; values are not annualized. */
export function rollingRisk(points: Point[], window = 30, tailProbability = 0.05): RollingRiskPoint[] {
  if (!Number.isInteger(window) || window < 2) throw new RangeError("window must be an integer of at least 2");
  if (!Number.isFinite(tailProbability) || tailProbability <= 0 || tailProbability >= 0.5) {
    throw new RangeError("tailProbability must be greater than 0 and less than 0.5");
  }

  const ordered = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const observations = returns(ordered);
  return observations.map((point, index) => {
    const windowRows = observations.slice(Math.max(0, index - window + 1), index + 1);
    const values = windowRows.map((row) => row.value).filter(Number.isFinite);
    const sampleCount = values.length;
    if (windowRows.length < window || sampleCount < window) {
      return {
        date: point.date,
        value: point.value,
        sampleCount,
        tailSampleCount: null,
        unit: "% per observation",
        realizedVolatilityPct: null,
        downsideSemideviationPct: null,
        historicalVaRPct: null,
        expectedShortfallPct: null,
      };
    }

    const mean = values.reduce((sum, value) => sum + value, 0) / sampleCount;
    const realizedVolatilityPct = Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (sampleCount - 1),
    );
    const downsideSemideviationPct = Math.sqrt(
      values.reduce((sum, value) => sum + Math.min(value, 0) ** 2, 0) / sampleCount,
    );
    const lowerReturnQuantile = quantile(values, tailProbability);
    const tailValues = lowerReturnQuantile === null
      ? []
      : values.filter((value) => value <= lowerReturnQuantile);
    const tailMean = tailValues.length
      ? tailValues.reduce((sum, value) => sum + value, 0) / tailValues.length
      : null;
    const expectedShortfallPct = tailMean === null ? null : tailMean === 0 ? 0 : -tailMean;
    const historicalVaRPct = lowerReturnQuantile === null
      ? null
      : lowerReturnQuantile === 0 ? 0 : -lowerReturnQuantile;

    return {
      date: point.date,
      value: point.value,
      sampleCount,
      tailSampleCount: tailValues.length,
      unit: "% per observation",
      realizedVolatilityPct,
      downsideSemideviationPct,
      historicalVaRPct,
      expectedShortfallPct,
    };
  });
}

export type VolatilityRegimePoint = Point & {
  baselinePct: number;
  thresholdPct: number;
  multiplier: number;
  state: "normal" | "high";
};

/** Classifies trailing volatility against a median built only from preceding estimates. */
export function rollingVolatilityRegimes(
  points: Point[],
  volatilityWindow = 30,
  baselineWindow = 60,
  thresholdMultiplier = 1.5,
): VolatilityRegimePoint[] {
  if (!Number.isInteger(volatilityWindow) || volatilityWindow < 2) {
    throw new RangeError("volatilityWindow must be an integer of at least 2");
  }
  if (!Number.isInteger(baselineWindow) || baselineWindow < 1) {
    throw new RangeError("baselineWindow must be a positive integer");
  }
  if (!Number.isFinite(thresholdMultiplier) || thresholdMultiplier <= 0) {
    throw new RangeError("thresholdMultiplier must be positive and finite");
  }

  const history = rollingRisk(points, volatilityWindow)
    .filter((point): point is typeof point & { realizedVolatilityPct: number } =>
      point.realizedVolatilityPct !== null && Number.isFinite(point.realizedVolatilityPct),
    );
  return history.flatMap((point, index) => {
    if (index < baselineWindow) return [];
    const baselinePct = quantile(
      history.slice(index - baselineWindow, index).map((prior) => prior.realizedVolatilityPct),
      0.5,
    );
    if (baselinePct === null || baselinePct <= 0) return [];
    const thresholdPct = baselinePct * thresholdMultiplier;
    return [{
      date: point.date,
      value: point.realizedVolatilityPct,
      baselinePct,
      thresholdPct,
      multiplier: thresholdMultiplier,
      state: point.realizedVolatilityPct > thresholdPct ? "high" as const : "normal" as const,
    }];
  });
}

export type ConditionalRegimeCorrelation = {
  state: "normal" | "high";
  count: number;
  correlation: number | null;
};

/** Joins pair returns to the last regime known on that date; stale labels are omitted. */
export function conditionalCorrelationByVolatilityRegime(
  pairs: PairedReturn[],
  regimes: VolatilityRegimePoint[],
  maxAgeDays = 7,
): ConditionalRegimeCorrelation[] {
  if (!Number.isInteger(maxAgeDays) || maxAgeDays < 0) {
    throw new RangeError("maxAgeDays must be a non-negative integer");
  }
  const orderedPairs = [...pairs].sort((a, b) => a.date.localeCompare(b.date));
  const orderedRegimes = [...regimes].sort((a, b) => a.date.localeCompare(b.date));
  const samples: Record<"normal" | "high", { left: number[]; right: number[] }> = {
    normal: { left: [], right: [] },
    high: { left: [], right: [] },
  };

  for (const pair of orderedPairs) {
    let low = 0;
    let high = orderedRegimes.length - 1;
    let match = -1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (orderedRegimes[mid].date <= pair.date) {
        match = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    if (match < 0) continue;
    const regime = orderedRegimes[match];
    const ageDays = (Date.parse(pair.date) - Date.parse(regime.date)) / 86_400_000;
    if (ageDays < 0 || ageDays > maxAgeDays || !Number.isFinite(pair.left) || !Number.isFinite(pair.right)) continue;
    samples[regime.state].left.push(pair.left);
    samples[regime.state].right.push(pair.right);
  }

  return (["normal", "high"] as const).map((state) => ({
    state,
    count: samples[state].left.length,
    correlation: correlation(samples[state].left, samples[state].right),
  }));
}

export type EventAnnotation = {
  id: string | number;
  title: string;
  date: string;
  category: string;
  source: string | null;
  endsOn?: string | null;
};

export type AlignedEventAnnotation = EventAnnotation & { chartDate: string };

export type AnomalyAnnotation = {
  id: string;
  title: string;
  date: string;
  value: number;
  score: number;
  direction: "high" | "low";
  method: "rolling-mad";
};
export type AlignedAnomalyAnnotation = AnomalyAnnotation & { chartDate: string };

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  if (!ordered.length) return NaN;
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

/** Flags unusual transformed observations using a trailing median/MAD score. This is descriptive screening, not a causal or predictive signal. */
export function rollingAnomalies(points: Point[], window = 30, threshold = 3): AnomalyAnnotation[] {
  if (window < 5 || threshold <= 0) return [];
  const ordered = points.filter((point) => Number.isFinite(point.value)).sort((a, b) => a.date.localeCompare(b.date));
  const anomalies: AnomalyAnnotation[] = [];
  for (let index = window; index < ordered.length; index += 1) {
    const sample = ordered.slice(index - window, index).map((point) => point.value);
    const center = median(sample);
    const mad = median(sample.map((value) => Math.abs(value - center)));
    const mean = sample.reduce((sum, value) => sum + value, 0) / sample.length;
    const standardDeviation = Math.sqrt(sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, sample.length - 1));
    const scale = mad > 0 ? 1.4826 * mad : standardDeviation;
    const delta = ordered[index].value - center;
    const score = scale > 0 ? delta / scale : delta === 0 ? 0 : Math.sign(delta) * Infinity;
    if (Math.abs(score) < threshold) continue;
    anomalies.push({
      id: `anomaly-${ordered[index].date}`,
      title: `ناهنجاری آماری · امتیاز ${Number.isFinite(score) ? score.toFixed(1) : "∞"}`,
      date: ordered[index].date,
      value: ordered[index].value,
      score,
      direction: score >= 0 ? "high" : "low",
      method: "rolling-mad",
    });
  }
  return anomalies;
}

/** Places anomaly markers on the next observed x-axis date, using the event alignment rule. */
export function alignAnomalyAnnotations(anomalies: AnomalyAnnotation[], dates: string[]): AlignedAnomalyAnnotation[] {
  const axisDates = [...new Set(dates)].sort();
  if (!axisDates.length) return [];
  return anomalies.flatMap((anomaly) => {
    if (anomaly.date < axisDates[0] || anomaly.date > axisDates.at(-1)!) return [];
    const chartDate = axisDates.find((date) => date >= anomaly.date);
    return chartDate ? [{ ...anomaly, chartDate }] : [];
  }).sort((left, right) => left.chartDate.localeCompare(right.chartDate));
}

/** Places each published event on the next observed x-axis date, omitting out-of-range events. */
export function alignEventAnnotations(events: EventAnnotation[], dates: string[]): AlignedEventAnnotation[] {
  const axisDates = [...new Set(dates)].sort();
  if (!axisDates.length) return [];
  const aligned: AlignedEventAnnotation[] = [];
  for (const event of events) {
    if (event.date < axisDates[0] || event.date > axisDates.at(-1)!) continue;
    let low = 0;
    let high = axisDates.length - 1;
    let match = -1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (axisDates[mid] >= event.date) {
        match = mid;
        high = mid - 1;
      } else low = mid + 1;
    }
    if (match >= 0) aligned.push({ ...event, chartDate: axisDates[match] });
  }
  return aligned.sort((a, b) => a.chartDate.localeCompare(b.chartDate));
}

export type DrawdownSpell = {
  peakDate: string;
  troughDate: string;
  recoveryDate: string | null;
  depthPct: number;
  durationObservations: number;
  recoveryObservations: number | null;
  status: "recovered" | "ongoing" | "censored";
};

/** Drawdown episodes are measured on observed levels; invalid prices censor the current spell. */
export function drawdownSpells(points: Point[]): DrawdownSpell[] {
  const ordered = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const spells: DrawdownSpell[] = [];
  let segmentIndex = -1;
  let peak: { date: string; value: number; index: number } | null = null;
  let active: {
    peakDate: string;
    peakIndex: number;
    troughDate: string;
    troughIndex: number;
    depthPct: number;
  } | null = null;

  for (const point of ordered) {
    if (!Number.isFinite(point.value) || point.value <= 0) {
      if (active) {
        spells.push({
          peakDate: active.peakDate,
          troughDate: active.troughDate,
          recoveryDate: null,
          depthPct: active.depthPct,
          durationObservations: Math.max(0, segmentIndex - active.peakIndex),
          recoveryObservations: null,
          status: "censored",
        });
      }
      segmentIndex = -1;
      peak = null;
      active = null;
      continue;
    }

    segmentIndex += 1;
    if (!peak) {
      peak = { date: point.date, value: point.value, index: segmentIndex };
      continue;
    }

    if (point.value >= peak.value) {
      if (active) {
        spells.push({
          peakDate: active.peakDate,
          troughDate: active.troughDate,
          recoveryDate: point.date,
          depthPct: active.depthPct,
          durationObservations: segmentIndex - active.peakIndex,
          recoveryObservations: segmentIndex - active.troughIndex,
          status: "recovered",
        });
      }
      peak = { date: point.date, value: point.value, index: segmentIndex };
      active = null;
      continue;
    }

    const depthPct = (point.value / peak.value - 1) * 100;
    if (!active) {
      active = {
        peakDate: peak.date,
        peakIndex: peak.index,
        troughDate: point.date,
        troughIndex: segmentIndex,
        depthPct,
      };
    } else if (depthPct < active.depthPct) {
      active.troughDate = point.date;
      active.troughIndex = segmentIndex;
      active.depthPct = depthPct;
    }
  }

  if (active) {
    spells.push({
      peakDate: active.peakDate,
      troughDate: active.troughDate,
      recoveryDate: null,
      depthPct: active.depthPct,
      durationObservations: Math.max(0, segmentIndex - active.peakIndex),
      recoveryObservations: null,
      status: "ongoing",
    });
  }
  return spells;
}

export function quantile(values: number[], fraction: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * Math.max(0, Math.min(1, fraction));
  const low = Math.floor(position);
  return sorted[low] + (sorted[Math.ceil(position)] - sorted[low]) * (position - low);
}

export function riskSummary(points: Point[], window = 30) {
  const samples = returns(points);
  const volatility = rollingVariance(samples, window).filter((p) => Number.isFinite(p.value)).map((p) => ({ ...p, value: Math.sqrt(p.value) }));
  const latest = volatility.at(-1)?.value;
  // Strict comparisons give ties a mid-rank instead of marking flat markets as stressed.
  const percentile = latest === undefined || volatility.length < 60 ? null :
    volatility.reduce((sum, p) => sum + (p.value < latest ? 1 : p.value === latest ? 0.5 : 0), 0) / volatility.length * 100;
  const drawdown = drawdowns(points);
  const tail = samples.slice(-window).map((p) => Math.expm1(p.value / 100) * 100);
  const downside = tail.length === window && tail.every(Number.isFinite) ? quantile(tail, 0.05) : null;
  const finiteDrawdowns = drawdown.map((p) => p.value).filter(Number.isFinite);
  return { volatility, sigma: latest ?? null, percentile, drawdown,
    currentDrawdown: drawdown.at(-1)?.value ?? null,
    maxDrawdown: finiteDrawdowns.length ? Math.min(...finiteDrawdowns) : null, downside };
}

export type Sensitivity = { beta: number; alpha: number; rSquared: number; residualSigma: number; count: number; minShock: number; maxShock: number; start: string; end: string };
export function sensitivityModel(pairs: PairedReturn[], window = 120): Sensitivity | null {
  const sample = pairs.slice(-window);
  if (sample.length < 30 || sample.some((p) => !Number.isFinite(p.left) || !Number.isFinite(p.right))) return null;
  const xMean = sample.reduce((sum, p) => sum + p.right, 0) / sample.length;
  const yMean = sample.reduce((sum, p) => sum + p.left, 0) / sample.length;
  const xx = sample.reduce((sum, p) => sum + (p.right - xMean) ** 2, 0);
  const yy = sample.reduce((sum, p) => sum + (p.left - yMean) ** 2, 0);
  if (xx < 1e-10 || yy < 1e-10) return null;
  const beta = sample.reduce((sum, p) => sum + (p.right - xMean) * (p.left - yMean), 0) / xx;
  const alpha = yMean - beta * xMean;
  const residualSum = sample.reduce((sum, p) => sum + (p.left - alpha - beta * p.right) ** 2, 0);
  return { beta, alpha, rSquared: Math.max(0, Math.min(1, 1 - residualSum / yy)),
    residualSigma: Math.sqrt(residualSum / (sample.length - 2)), count: sample.length,
    minShock: Math.min(...sample.map((p) => p.right)), maxShock: Math.max(...sample.map((p) => p.right)),
    start: sample[0].date, end: sample.at(-1)!.date };
}
export function scenarioEstimate(model: Sensitivity, simpleShock: number) {
  if (!Number.isFinite(simpleShock) || simpleShock <= -100) return null;
  const shock = Math.log1p(simpleShock / 100) * 100;
  const estimate = model.alpha + model.beta * shock;
  const simple = (value: number) => Math.expm1(value / 100) * 100;
  return { value: simple(estimate), impact: simple(estimate) - simple(model.alpha), baseline: simple(model.alpha),
    low: simple(estimate - 1.96 * model.residualSigma),
    high: simple(estimate + 1.96 * model.residualSigma), extrapolated: shock < model.minShock || shock > model.maxShock };
}

export function repeatedShockPath(simpleShockPct: number, periods: number) {
  if (!Number.isFinite(simpleShockPct) || simpleShockPct <= -100 || !Number.isInteger(periods) || periods < 1 || periods > 120) return [];
  const multiplier = 1 + simpleShockPct / 100;
  const path = Array.from({ length: periods }, (_, index) => {
    const indexValue = 100 * multiplier ** (index + 1);
    return { period: index + 1, indexValue, cumulativeChangePct: indexValue - 100 };
  });
  return path.every((point) => Number.isFinite(point.indexValue)) ? path : [];
}

export function relativePerformance(left: Point[], right: Point[]): Point[] {
  const lookup = new Map(right.map((p) => [p.date, p.value]));
  const joined = left.flatMap((p) => {
    const value = lookup.get(p.date);
    return value && value > 0 && p.value > 0 ? [{ date: p.date, value: p.value / value }] : [];
  });
  const base = joined[0]?.value;
  return base ? joined.map((p) => ({ ...p, value: p.value / base * 100 })) : [];
}

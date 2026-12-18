import { correlation, rollingCorrelationFromPairs, type PairedChange } from "./analytics";
import type { Point, Series } from "./data";

export type ResearchObservation = {
  previousDate: string;
  date: string;
  leftPreviousLevel: number;
  rightPreviousLevel: number;
  leftLevel: number;
  rightLevel: number;
  leftChange: number;
  rightChange: number;
  intervalDays: number;
};

export type CaseResult = {
  observations: ResearchObservation[];
  leftLevels: Point[];
  rightLevels: Point[];
  leftChanges: Point[];
  rightChanges: Point[];
  paired: PairedChange[];
  rolling: Point[];
  firstDate: string | null;
  lastDate: string | null;
  commonLevels: number;
  omittedInvalid: number;
  correlation: number | null;
};

function ordered(points: Point[]) {
  return [...points].filter((point) => Number.isFinite(point.value)).sort((a, b) => a.date.localeCompare(b.date));
}

function cutoffFromLatest(points: Point[], months: 3 | 12 | null) {
  if (months === null || points.length === 0) return null;
  const date = new Date(`${points.at(-1)!.date}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

export function sharedSessionCase(
  left: Series,
  right: Series,
  months: 3 | 12 | null,
): CaseResult {
  const leftPoints = ordered(left.points);
  const rightByDate = new Map(ordered(right.points).map((point) => [point.date, point]));
  const allLevels = leftPoints.flatMap((leftPoint) => {
    const rightPoint = rightByDate.get(leftPoint.date);
    return rightPoint ? [{ date: leftPoint.date, left: leftPoint, right: rightPoint }] : [];
  });
  const endDate = allLevels.at(-1)?.date;
  const cutoff = cutoffFromLatest(allLevels.map(({ date }) => ({ date, value: 1 })), months);
  const levels = allLevels.filter(({ date }) => date >= (cutoff ?? allLevels[0]?.date ?? "") && date <= (endDate ?? ""));
  const observations: ResearchObservation[] = [];
  let omittedInvalid = 0;
  for (let index = 1; index < levels.length; index += 1) {
    const previous = levels[index - 1];
    const current = levels[index];
    const intervalDays = (Date.parse(current.date) - Date.parse(previous.date)) / 86_400_000;
    const valid = previous.left.value > 0 && current.left.value > 0 && previous.right.value > 0 && current.right.value > 0;
    if (!valid || intervalDays <= 0) {
      omittedInvalid += 1;
      continue;
    }
    observations.push({
      previousDate: previous.date,
      date: current.date,
      leftPreviousLevel: previous.left.value,
      rightPreviousLevel: previous.right.value,
      leftLevel: current.left.value,
      rightLevel: current.right.value,
      leftChange: Math.log(current.left.value / previous.left.value) * 100,
      rightChange: Math.log(current.right.value / previous.right.value) * 100,
      intervalDays,
    });
  }
  const paired = observations.map((row) => ({ date: row.date, left: row.leftChange, right: row.rightChange }));
  return {
    observations,
    leftLevels: levels.map(({ date, left: point }) => ({ date, value: point.value })),
    rightLevels: levels.map(({ date, right: point }) => ({ date, value: point.value })),
    leftChanges: observations.map(({ date, leftChange }) => ({ date, value: leftChange })),
    rightChanges: observations.map(({ date, rightChange }) => ({ date, value: rightChange })),
    paired,
    rolling: rollingCorrelationFromPairs(paired, 60),
    firstDate: observations[0]?.previousDate ?? levels[0]?.date ?? null,
    lastDate: observations.at(-1)?.date ?? levels.at(-1)?.date ?? null,
    commonLevels: levels.length,
    omittedInvalid,
    correlation: correlation(paired.map(({ left: value }) => value), paired.map(({ right: value }) => value)),
  };
}

function monthOrdinal(date: string) {
  const [year, month] = date.slice(0, 7).split("-").map(Number);
  return year * 12 + month;
}

export function quarterlyCpiCase(
  liquidity: Series,
  cpi: Series,
  months: 3 | 12 | null,
): CaseResult {
  const liquidityByDate = new Map(ordered(liquidity.points).map((point) => [point.date, point]));
  const allLevels = ordered(cpi.points).flatMap((cpiPoint) => {
    const liquidityPoint = liquidityByDate.get(cpiPoint.date);
    return liquidityPoint ? [{ date: cpiPoint.date, left: liquidityPoint, right: cpiPoint }] : [];
  });
  const endDate = allLevels.at(-1)?.date;
  const cutoff = cutoffFromLatest(allLevels.map(({ date }) => ({ date, value: 1 })), months);
  const levels = allLevels.filter(({ date }) => date >= (cutoff ?? allLevels[0]?.date ?? "") && date <= (endDate ?? ""));
  const observations: ResearchObservation[] = [];
  const leftChanges: Point[] = [];
  const rightChanges: Point[] = [];
  let omittedInvalid = 0;
  for (let index = 1; index < levels.length; index += 1) {
    const previous = levels[index - 1];
    const current = levels[index];
    if (monthOrdinal(current.date) - monthOrdinal(previous.date) !== 3) {
      omittedInvalid += 1;
      leftChanges.push({ date: current.date, value: NaN });
      rightChanges.push({ date: current.date, value: NaN });
      continue;
    }
    if (previous.left.value <= 0 || current.left.value <= 0 || previous.right.value <= 0 || current.right.value <= 0) {
      omittedInvalid += 1;
      leftChanges.push({ date: current.date, value: NaN });
      rightChanges.push({ date: current.date, value: NaN });
      continue;
    }
    const leftChange = (current.left.value / previous.left.value - 1) * 100;
    const rightChange = (current.right.value / previous.right.value - 1) * 100;
    observations.push({
      previousDate: previous.date,
      date: current.date,
      leftPreviousLevel: previous.left.value,
      rightPreviousLevel: previous.right.value,
      leftLevel: current.left.value,
      rightLevel: current.right.value,
      leftChange,
      rightChange,
      intervalDays: (Date.parse(current.date) - Date.parse(previous.date)) / 86_400_000,
    });
    leftChanges.push({ date: current.date, value: leftChange });
    rightChanges.push({ date: current.date, value: rightChange });
  }
  const paired = observations.map(({ date, leftChange, rightChange }) => ({ date, left: leftChange, right: rightChange }));
  return {
    observations,
    leftLevels: levels.map(({ date, left: point }) => ({ date, value: point.value })),
    rightLevels: levels.map(({ date, right: point }) => ({ date, value: point.value })),
    leftChanges,
    rightChanges,
    paired,
    rolling: [],
    firstDate: observations[0]?.previousDate ?? levels[0]?.date ?? null,
    lastDate: observations.at(-1)?.date ?? levels.at(-1)?.date ?? null,
    commonLevels: levels.length,
    omittedInvalid,
    correlation: null,
  };
}

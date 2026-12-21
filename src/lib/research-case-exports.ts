import type { ResearchCaseId } from "./app-route";
import type { Series } from "./data";
import type { CaseResult } from "./research-cases";
import { dailyCaseDiagnosticParameters, dailyCaseDiagnostics } from "./research-case-diagnostics";

export type CaseRange = 1 | 3 | 12 | null;

function exactSample(item: Series, result: CaseResult) {
  const byDate = new Map(item.points.map((point) => [point.date, point]));
  return result.leftLevels.flatMap(({ date }) => {
    const point = byDate.get(date);
    return point ? [point] : [];
  });
}

export function researchCaseCsvRows(
  caseId: ResearchCaseId,
  result: CaseResult,
  left: Series,
  right: Series,
): (string | number)[][] {
  const isQuarterly = caseId === "liquidity-cpi";
  const leftByDate = new Map(left.points.map((point) => [point.date, point]));
  const rightByDate = new Map(right.points.map((point) => [point.date, point]));
  const rollingByDate = new Map(result.rolling.map((point) => [point.date, point.value]));
  const header = isQuarterly
    ? ["period_start", "period_end", "interval_days", "liquidity_previous", "liquidity_current", "cpi_previous", "cpi_current", "liquidity_growth_pct", "cpi_growth_pct", "liquidity_previous_source_record_id", "liquidity_current_source_record_id", "cpi_previous_source_record_id", "cpi_current_source_record_id", "liquidity_previous_source_published_at", "liquidity_current_source_published_at", "cpi_previous_source_published_at", "cpi_current_source_published_at", "liquidity_previous_retrieved_at", "liquidity_current_retrieved_at", "cpi_previous_retrieved_at", "cpi_current_retrieved_at"]
    : ["period_start", "period_end", "interval_days", "usd_toman_previous", "usd_toman_current", "tedpix_previous", "tedpix_current", "usd_log_return_pct", "tedpix_log_return_pct", "rolling_correlation_60", "usd_previous_source_record_id", "usd_current_source_record_id", "tedpix_previous_source_record_id", "tedpix_current_source_record_id", "usd_previous_source_published_at", "usd_current_source_published_at", "tedpix_previous_source_published_at", "tedpix_current_source_published_at", "usd_previous_retrieved_at", "usd_current_retrieved_at", "tedpix_previous_retrieved_at", "tedpix_current_retrieved_at"];

  return [header, ...result.observations.map((row) => {
    const leftPrevious = leftByDate.get(row.previousDate);
    const leftCurrent = leftByDate.get(row.date);
    const rightPrevious = rightByDate.get(row.previousDate);
    const rightCurrent = rightByDate.get(row.date);
    const provenance = [
      leftPrevious?.sourceRecordId ?? "", leftCurrent?.sourceRecordId ?? "",
      rightPrevious?.sourceRecordId ?? "", rightCurrent?.sourceRecordId ?? "",
      leftPrevious?.sourcePublishedAt ?? "", leftCurrent?.sourcePublishedAt ?? "",
      rightPrevious?.sourcePublishedAt ?? "", rightCurrent?.sourcePublishedAt ?? "",
      leftPrevious?.retrievedAt ?? "", leftCurrent?.retrievedAt ?? "",
      rightPrevious?.retrievedAt ?? "", rightCurrent?.retrievedAt ?? "",
    ];
    const values: (string | number)[] = [
      row.previousDate, row.date, row.intervalDays,
      row.leftPreviousLevel, row.leftLevel, row.rightPreviousLevel, row.rightLevel,
      row.leftChange, row.rightChange,
    ];
    if (isQuarterly) return [...values, ...provenance];
    const rolling = rollingByDate.get(row.date);
    return [...values, Number.isFinite(rolling) ? rolling! : "", ...provenance];
  })];
}

export function researchCaseManifest(
  caseId: ResearchCaseId,
  result: CaseResult,
  left: Series,
  right: Series,
  range: CaseRange,
  snapshotAt: string | null,
  snapshotId: string | null = null,
  snapshotUrl: string | null = null,
) {
  const isQuarterly = caseId === "liquidity-cpi";
  const diagnostics = isQuarterly ? null : dailyCaseDiagnostics(result, left.points);
  const series = [left, right].map((item) => {
    const sample = exactSample(item, result);
    return {
      id: item.id,
      title: item.title,
      unit: item.unit,
      frequency: item.frequency,
      publisher: item.source,
      observation_n: sample.length,
      publication_timestamp_n: sample.filter((point) => Boolean(point.sourcePublishedAt)).length,
      observations: sample.map((point) => ({
        date: point.date,
        value: point.value,
        source_record_id: point.sourceRecordId ?? null,
        source_published_at: point.sourcePublishedAt ?? null,
        retrieved_at: point.retrievedAt ?? null,
      })),
    };
  });

  return {
    case_id: caseId,
    method_version: "1.0.1",
    dataset_snapshot_at: snapshotAt,
    dataset_snapshot_id: snapshotId,
    dataset_snapshot_url: snapshotUrl,
    parameters: {
      range_months: range,
      range_rule: "subtract calendar months from the latest shared observation date, clamping to the last day of the target month; include both boundaries",
      start_date: result.firstDate,
      end_date: result.lastDate,
      transform: isQuarterly
        ? "simple quarter-over-quarter growth: 100 * (current / previous - 1)"
        : "log return between adjacent exact shared observation dates: 100 * ln(current / previous)",
      alignment: isQuarterly
        ? "exact matching Iranian quarter-end observation dates; retain adjacent Gregorian month ordinals exactly three months apart"
        : "exact shared observation dates only; compute changes between adjacent shared dates",
      rolling_correlation_window: isQuarterly ? null : 60,
      sample_n: result.observations.length,
      shared_level_n: result.commonLevels,
      excluded_intervals: result.omittedInvalid,
      full_sample_correlation: result.correlation,
      rolling_correlation: isQuarterly
        ? []
        : result.rolling.map((point) => ({ date: point.date, value: Number.isFinite(point.value) ? point.value : null })),
    },
    series,
    advanced_analysis: diagnostics ? {
      parameters: dailyCaseDiagnosticParameters,
      regime_input_series_id: left.id,
      regime_input_history: diagnostics.input.map((point) => ({
        date: point.date,
        value: point.value,
        source_record_id: point.sourceRecordId ?? null,
        source_published_at: point.sourcePublishedAt ?? null,
        retrieved_at: point.retrievedAt ?? null,
      })),
      lag_correlations: diagnostics.lag,
      subperiod_correlations: diagnostics.halves,
      regime_correlations: diagnostics.regimes,
    } : null,
    evidence: "descriptive historical association; publication timing is incomplete and the bundle does not support point-in-time reconstruction",
    observations: result.observations,
  };
}

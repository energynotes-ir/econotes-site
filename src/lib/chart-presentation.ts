import type { Frequency, Group } from "./data";

type SeriesChartMetadata = {
  id: string;
  group: Group;
  unit: string;
  frequency: Frequency;
};

const periodEndMonetaryStocks = new Set([
  "liquidity",
  "liquidity-supply",
  "foreign-assets",
  "government-debt",
  "money",
  "other-liquidity",
  "private-debt",
  "quasi",
]);
const periodFlowSeries = new Set(["omo-outright", "omo-repo", "omo-reverse-repo"]);

export type ChartObservationMode = "held-level" | "period-flow" | "period-observation";

export function chartObservationMode(series: SeriesChartMetadata): ChartObservationMode {
  if (periodFlowSeries.has(series.id)) return "period-flow";

  const isMonetaryStock = series.group === "money" &&
    (series.id.startsWith("base-") || periodEndMonetaryStocks.has(series.id));
  const isPriceIndex = series.group === "prices" && series.unit.startsWith("شاخص");

  return series.frequency !== "daily" && (isMonetaryStock || isPriceIndex)
    ? "held-level"
    : "period-observation";
}

export function shouldShowObservationMarkers(frequency: Frequency, observationCount: number): boolean {
  return frequency !== "daily" && observationCount > 0 && observationCount <= 60;
}

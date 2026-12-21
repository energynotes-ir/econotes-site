import {
  conditionalCorrelationByVolatilityRegime,
  laggedCorrelationProfile,
  rollingVolatilityRegimes,
  splitCorrelationBySubperiod,
} from "./analytics";
import type { Point } from "./data";
import type { CaseResult } from "./research-cases";

export const dailyCaseDiagnosticParameters = {
  maxLag: 4,
  lagMinimumSamples: 10,
  subperiodMinimumSamples: 30,
  volatilityWindow: 30,
  baselineWindow: 60,
  thresholdMultiplier: 1.5,
  maxRegimeAgeDays: 7,
  regimeDisplayMinimumSamples: 30,
} as const;

export function dailyCaseDiagnostics(result: CaseResult, leftHistory: Point[]) {
  const parameters = dailyCaseDiagnosticParameters;
  const input = leftHistory.filter((point) => point.date <= (result.lastDate ?? ""));
  const labels = rollingVolatilityRegimes(input, parameters.volatilityWindow, parameters.baselineWindow, parameters.thresholdMultiplier);
  return {
    input,
    lag: laggedCorrelationProfile(result.paired, parameters.maxLag, parameters.lagMinimumSamples),
    halves: splitCorrelationBySubperiod(result.paired, parameters.subperiodMinimumSamples),
    regimes: conditionalCorrelationByVolatilityRegime(result.paired, labels, parameters.maxRegimeAgeDays),
  };
}

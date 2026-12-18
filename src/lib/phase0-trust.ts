import type { Series } from "./data";

export const pilotSeriesIds = [
  "usd-free", "usd-official", "usd-real", "cpi-mom-cbi", "cpi-yoy-cbi",
  "liquidity", "base-money", "omo-repo", "yield", "yield-history", "tedpix",
  "gold", "gold-world", "cpi-ir-cbi",
] as const;

export function missingPilotSeries(series: readonly Pick<Series, "id">[]) {
  const available = new Set(series.map(({ id }) => id));
  return pilotSeriesIds.filter((id) => !available.has(id));
}

const maxAgeDays = { daily: 7, weekly: 21, monthly: 65, quarterly: 180 };
const dayMs = 86_400_000;

export function seriesFreshness(item: Series, today: string, now: number) {
  if (!pilotSeriesIds.some((id) => id === item.id)) return null;
  const observed = item.points.at(-1);
  if (!observed) return null;
  const deadline = Date.parse(item.nextRelease?.scheduledAt ?? "");
  const sourceChecked = Date.parse(item.nextRelease?.verifiedAt ?? "");
  if (item.nextRelease && item.nextRelease.period > observed.date && deadline <= sourceChecked && sourceChecked <= now) return "delayed";
  const age = (Date.parse(today) - Date.parse(observed.date)) / dayMs;
  const threshold = maxAgeDays[item.frequency];
  return age > threshold ? "stale" : null;
}

export type WorldBankPoint = {
  year: string;
  value: number;
};

export type WorldBankNormalizedPoint = {
  date: string;
  value: number;
};

export type WorldBankComparison = {
  years: string[];
  left: WorldBankNormalizedPoint[];
  right: WorldBankNormalizedPoint[];
};

export type WorldBankSeriesShape = {
  group: string;
  points: WorldBankPoint[];
};

export type WorldBankSeriesEvidence = {
  firstYear: string;
  lastYear: string;
  observations: number;
  missingYears: string[];
  coverageLabel: "پوشش پیوسته" | "فاصلهٔ سالانه دارد" | "بدون پوشش";
};

export function worldBankSeriesEvidence(item: WorldBankSeriesShape): WorldBankSeriesEvidence {
  const years = item.points
    .map((point) => Number.parseInt(point.year, 10))
    .filter((year) => Number.isInteger(year))
    .sort((left, right) => left - right);
  if (!years.length) {
    return { firstYear: "—", lastYear: "—", observations: 0, missingYears: [], coverageLabel: "بدون پوشش" };
  }
  const firstYear = years[0];
  const lastYear = years.at(-1)!;
  const observedYears = new Set(years);
  const missingYears = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index)
    .filter((year) => !observedYears.has(year))
    .map(String);
  return {
    firstYear: String(firstYear),
    lastYear: String(lastYear),
    observations: item.points.length,
    missingYears,
    coverageLabel: missingYears.length ? "فاصلهٔ سالانه دارد" : "پوشش پیوسته",
  };
}

export function worldBankSeriesKind(group: string): string {
  if (group === "labor") return "برآورد مدل‌شدهٔ ILO";
  if (group === "income") return "شاخص درآمد و قدرت خرید WDI";
  if (group === "demography") return "برآورد جمعیتی WDI";
  if (group === "prices") return "شاخص قیمت کلان WDI";
  if (group === "trade") return "حساب‌های ملی تجارت WDI";
  return "حساب‌های ملی WDI";
}

export function worldBankPrecision(item: { group: string; unit: string }): number {
  if (item.group === "demography" && item.unit === "نفر") return 0;
  if (item.group === "income" && item.unit.includes("به ازای نفر")) return 0;
  return 2;
}

export function normalizedWorldBankComparison(left: WorldBankPoint[], right: WorldBankPoint[]): WorldBankComparison | null {
  const leftByYear = new Map(left.filter((point) => Number.isFinite(point.value)).map((point) => [point.year, point.value]));
  const rightByYear = new Map(right.filter((point) => Number.isFinite(point.value)).map((point) => [point.year, point.value]));
  const years = [...leftByYear.keys()].filter((year) => rightByYear.has(year)).sort();
  if (years.length < 2) return null;
  const leftBase = leftByYear.get(years[0]) ?? NaN;
  const rightBase = rightByYear.get(years[0]) ?? NaN;
  if (!Number.isFinite(leftBase) || !Number.isFinite(rightBase) || leftBase === 0 || rightBase === 0) return null;
  return {
    years,
    left: years.map((year) => ({ date: `${year}-01-01`, value: (leftByYear.get(year)! / leftBase) * 100 })),
    right: years.map((year) => ({ date: `${year}-01-01`, value: (rightByYear.get(year)! / rightBase) * 100 })),
  };
}

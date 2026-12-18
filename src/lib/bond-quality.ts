export type BondQualityInput = {
  price: number;
  ytm: number;
  last_traded_date: string;
  maturity_date: string;
};

export function bondQuality(bond: BondQualityInput, snapshotAt: string | null): "current" | "stale" | "invalid" | "unknown" {
  if (!Number.isFinite(bond.price) || bond.price <= 0 || !Number.isFinite(bond.ytm)) return "invalid";
  const snapshotTime = snapshotAt ? Date.parse(snapshotAt) : NaN;
  const parts = Number.isFinite(snapshotTime) ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(snapshotTime) : [];
  const datePart = (type: string) => parts.find((part) => part.type === type)?.value;
  const snapshotDate = parts.length ? `${datePart("year")}-${datePart("month")}-${datePart("day")}` : null;
  const reference = snapshotDate ? Date.parse(`${snapshotDate}T00:00:00Z`) : NaN;
  const traded = Date.parse(`${bond.last_traded_date}T00:00:00Z`);
  const maturity = Date.parse(`${bond.maturity_date}T00:00:00Z`);
  if (!Number.isFinite(reference) || !Number.isFinite(traded) || !Number.isFinite(maturity) || traded > reference) return "unknown";
  return reference - traded > 7 * 86_400_000 || maturity <= reference ? "stale" : "current";
}

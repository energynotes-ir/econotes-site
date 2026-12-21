export function subtractCalendarMonths(date: string, months: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result.toISOString().slice(0, 10);
}

export function withinVisibleDates<T extends { date: string }>(points: T[], visible: { date: string }[]): T[] {
  if (!visible.length) return [];
  const start = visible[0].date;
  const end = visible[visible.length - 1].date;
  return points.filter((point) => point.date >= start && point.date <= end);
}

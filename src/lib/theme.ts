const cssColor = (name: string, fallback: string) => `var(${name}, ${fallback})`;

export function resolveThemeColor(color: string): string {
  const match = color.match(/^var\((--[^,]+),\s*(.+)\)$/);
  if (!match || typeof window === "undefined") return match?.[2] ?? color;
  return getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim() || match[2];
}

export const themeColors = {
  primary: cssColor("--ec-color-mint", "#76ABAE"),
  secondary: cssColor("--ec-color-coral", "#FF5722"),
  accent: cssColor("--ec-color-blush", "#D2E1DF"),
  positive: cssColor("--ec-color-mint", "#76ABAE"),
  negative: cssColor("--ec-color-coral", "#FF5722"),
  violet: cssColor("--ec-color-violet", "#806A70"),
  cyan: cssColor("--ec-color-sage", "#4D777B"),
  orange: cssColor("--ec-color-orange", "#B84621"),
  gold: cssColor("--ec-color-cream", "#EFE8DD"),
  text: cssColor("--ec-color-charcoal", "#303841"),
  muted: cssColor("--ec-color-muted", "#56636A"),
  border: cssColor("--ec-color-line", "#C1CDCA"),
  grid: cssColor("--ec-color-grid", "#D5DEDA"),
  surface: cssColor("--ec-color-panel", "#F8F4EE"),
} as const;

export const chartColors = {
  text: themeColors.text,
  muted: themeColors.muted,
  axis: themeColors.text,
  grid: themeColors.grid,
  crosshair: themeColors.cyan,
  reference: cssColor("--ec-color-faint", "#657378"),
  event: themeColors.violet,
  anomaly: themeColors.orange,
  plot: themeColors.surface,
  tooltipBackground: cssColor("--ec-color-panel-2", "#FFFCF7"),
  tooltipText: themeColors.text,
  tooltipBorder: themeColors.border,
  primary: themeColors.cyan,
  secondary: themeColors.orange,
  accent: themeColors.text,
  positive: themeColors.cyan,
  negative: themeColors.orange,
  violet: themeColors.violet,
  cyan: themeColors.cyan,
  orange: themeColors.orange,
  gold: themeColors.violet,
} as const;

export const seriesPalette = [
  chartColors.primary,
  chartColors.secondary,
  chartColors.accent,
  chartColors.violet,
  chartColors.negative,
  chartColors.orange,
  chartColors.positive,
  chartColors.cyan,
] as const;

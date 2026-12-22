"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import type { EChartsOption, EChartsType, Payload } from "echarts";
import { Database, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { alignAnomalyAnnotations, alignEventAnnotations, scatterChartData, type AnomalyAnnotation, type EventAnnotation } from "@/lib/analytics";
import type { Point } from "@/lib/data";
import { formatDate, formatNumber } from "@/lib/data";
import { chartColors, resolveThemeColor } from "@/lib/theme";
import styles from "./chart.module.css";

const ReactECharts = dynamic(() => import("echarts-for-react"), { ssr: false });
const chartGroups = new Map<string, Set<EChartsType>>();
const synchronizingCharts = new WeakSet<EChartsType>();

function getChartFontFamily() {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim() || "sans-serif";
}

function formatTimestamp(timestamp: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(timestamp)) return formatDate(timestamp);
  const value = new Date(timestamp);
  if (!Number.isFinite(value.getTime())) return timestamp;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  }).format(value);
}

function formatAxisDate(value: string | number, spanDays: number) {
  const raw = String(value);
  const date = new Date(typeof value === "number" || raw.includes("T") ? value : raw + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return raw;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    ...(spanDays <= 90 ? { day: "numeric", month: "short" } : spanDays >= 4 * 365 ? { year: "numeric" } : { month: "short", year: "2-digit" }),
    timeZone: "UTC",
  }).format(date);
}

function formatExactAxisDate(value: string | number | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return formatDate(date.toISOString().slice(0, 10));
}

type Props = {
  points: Point[];
  name?: string;
  color?: string;
  height?: number;
  mini?: boolean;
  area?: boolean;
  unit?: string;
  step?: boolean;
  comparison?: { points: Point[]; name: string; color: string; step?: boolean };
  showMarkers?: boolean;
  eventDates?: string[];
  events?: EventAnnotation[];
  anomalies?: AnomalyAnnotation[];
  domain?: [number, number];
  referenceLine?: number;
  referenceLabel?: string;
  type?: "line" | "scatter" | "bar";
  sharedDates?: string[];
  syncGroup?: string;
  smooth?: boolean;
  showToolbar?: boolean;
  precision?: number;
  axisPrecision?: number;
  annualPeriod?: boolean;
  showDataTable?: boolean;
  transformLabel?: string;
  effectiveSampleCount?: number;
  sampleWindow?: number;
};

export default function Chart({
  points,
  name = "مقدار",
  color = chartColors.primary,
  height = 300,
  mini = false,
  area = false,
  unit = "",
  step = false,
  comparison,
  showMarkers = false,
  eventDates = [],
  events = [],
  anomalies = [],
  domain,
  referenceLine,
  referenceLabel,
  type = "line",
  sharedDates,
  syncGroup,
  smooth = false,
  showToolbar = true,
  annualPeriod = false,
  precision = 2,
  axisPrecision = 1,
  showDataTable = true,
  transformLabel,
  effectiveSampleCount,
  sampleWindow,
}: Props) {
  const chartRef = useRef<EChartsType | null>(null);
  const chartFontFamily = getChartFontFamily();
  const resolvedChartColors = Object.fromEntries(
    Object.entries(chartColors).map(([key, value]) => [key, resolveThemeColor(value)]),
  ) as typeof chartColors;
  const resolvedColor = resolveThemeColor(color);
  const resolvedComparisonColor = comparison ? resolveThemeColor(comparison.color) : undefined;
  const visible = points
    .filter((point) => Number.isFinite(point.value))
    .sort((left, right) => left.date.localeCompare(right.date));
  const comparisonVisible = comparison?.points
    .filter((point) => Number.isFinite(point.value))
    .sort((left, right) => left.date.localeCompare(right.date));
  const primary = new Map(visible.map((point) => [point.date, point]));
  const secondary = comparisonVisible
    ? new Map(comparisonVisible.map((point) => [point.date, point]))
    : null;
  const hasProvenance = [...points, ...(comparison?.points ?? [])].some(
    (point) => point.sourcePublishedAt || point.retrievedAt,
  );
  const dates = sharedDates ?? [...new Set([
    ...points.map((point) => point.date),
    ...(comparison?.points ?? []).map((point) => point.date),
  ])].sort();
  const dateSpanDays = dates.length > 1
    ? Math.max(0, (Date.parse(dates.at(-1)! + "T00:00:00Z") - Date.parse(dates[0] + "T00:00:00Z")) / 86_400_000)
    : 0;
  const marks = [...new Set(eventDates
    .map((date) => dates.find((candidate) => candidate >= date))
    .filter((date): date is string => Boolean(date)))];
  const eventMarks = alignEventAnnotations(events, dates);
  const anomalyMarks = alignAnomalyAnnotations(anomalies, dates);
  const usableReferenceLine = Number.isFinite(referenceLine) ? referenceLine : undefined;
  const baselineLabel = referenceLabel ?? (usableReferenceLine === 0
    ? "مرجع صفر"
    : usableReferenceLine === 100
      ? "مبنای ۱۰۰"
      : usableReferenceLine === undefined
        ? ""
        : "مبنای " + formatNumber(usableReferenceLine, 2));
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]!);

  let observedMin = Infinity;
  let observedMax = -Infinity;
  for (const point of [...visible, ...(comparisonVisible ?? [])]) {
    observedMin = Math.min(observedMin, point.value);
    observedMax = Math.max(observedMax, point.value);
  }
  const observedRange = observedMax - observedMin;
  const axisPadding = Math.max(observedRange, Math.abs(observedMin), Math.abs(observedMax), 1) * 0.06;
  const referenceMin = usableReferenceLine === undefined
    ? undefined
    : Math.min(observedMin, usableReferenceLine) - (observedMin < usableReferenceLine ? axisPadding : 0);
  const referenceMax = usableReferenceLine === undefined
    ? undefined
    : Math.max(observedMax, usableReferenceLine) + (observedMax > usableReferenceLine ? axisPadding : 0);
  const yAxisMin = domain?.[0] ?? (observedRange === 0 && usableReferenceLine !== undefined
    ? usableReferenceLine - axisPadding
    : referenceMin);
  const yAxisMax = domain?.[1] ?? (observedRange === 0 && usableReferenceLine !== undefined
    ? usableReferenceLine + axisPadding
    : referenceMax);
  const enableZoom = !mini && dates.length > 1 && (Boolean(syncGroup) || type === "line" || visible.length >= 30);
  const dataTableDates = dates.filter((date) => primary.has(date) || secondary?.has(date));
  const dataTableLimit = 240;
  const dataTableRows = dataTableDates.length > dataTableLimit ? dataTableDates.slice(-dataTableLimit) : dataTableDates;
  const dataTableTruncated = dataTableRows.length < dataTableDates.length;

  const markLineData = [
    ...(usableReferenceLine === undefined ? [] : [{
      name: baselineLabel,
      yAxis: usableReferenceLine,
      lineStyle: { color: resolvedChartColors.reference, type: "dashed" as const, width: 1, opacity: 0.85 },
      label: { show: false },
      tooltip: { show: false },
    }]),
    ...(!mini && type !== "scatter" ? [
      ...marks.map((date) => ({
        name: "رویداد · " + formatDate(date),
        xAxis: date,
        lineStyle: { color: resolvedChartColors.event, type: "dotted" as const, width: 1, opacity: 0.62 },
        label: { show: false },
      })),
      ...eventMarks.map((event) => ({
        name: event.title + " · " + formatDate(event.date) + " · " + event.category,
        xAxis: event.chartDate,
        lineStyle: { color: resolvedChartColors.event, type: "dotted" as const, width: 1.1, opacity: 0.75 },
        label: { show: false },
      })),
    ] : []),
  ];

  const anomalyPoints = anomalyMarks.flatMap((anomaly) => {
    const point = primary.get(anomaly.chartDate);
    if (!point) return [];
    return [{
      name: anomaly.title + " · " + formatDate(anomaly.date),
      coord: [Date.parse(anomaly.chartDate + "T00:00:00Z"), point.value] as [number, number],
      value: point.value,
      symbolSize: 9,
      symbol: "circle" as const,
      itemStyle: {
        color: resolvedChartColors.anomaly,
        borderColor: resolvedChartColors.plot,
        borderWidth: 1.5,
      },
    }];
  });

  const linePoints = (lookup: Map<string, Point> | null) => dates.map((date) => [
    Date.parse(date + "T00:00:00Z"),
    lookup?.get(date)?.value ?? null,
  ]);
  const markLine = !mini && markLineData.length ? {
    symbol: ["none", "none"] as ["none", "none"],
    animation: false,
    tooltip: { show: true, trigger: "item" as const },
    label: { show: false },
    data: markLineData,
  } : undefined;
  const mainSeries = type === "scatter" ? {
    name,
    type: "scatter" as const,
    data: scatterChartData(visible),
    showSymbol: true,
    symbol: "circle" as const,
    symbolSize: 8,
    itemStyle: { color: resolvedColor, borderColor: resolvedChartColors.plot, borderWidth: 1.5 },
    emphasis: { focus: "series" as const, scale: true, itemStyle: { borderColor: resolvedChartColors.text, borderWidth: 2 } },
    markLine,
  } : type === "bar" ? {
    name,
    type: "bar" as const,
    data: linePoints(primary),
    encode: { x: 0, y: 1 },
    barMinWidth: 2,
    barMaxWidth: 14,
    barGap: "10%",
    itemStyle: { color: resolvedColor, borderRadius: [2, 2, 0, 0] },
    emphasis: { focus: "series" as const, itemStyle: { opacity: 0.82 } },
    markPoint: anomalyPoints.length ? {
      symbol: "circle",
      label: { show: false },
      data: anomalyPoints,
    } : undefined,
    markLine,
  } : {
    name,
    type: "line" as const,
    data: linePoints(primary),
    smooth: smooth && !step ? 0.18 : false,
    step: step ? "end" as const : undefined,
    connectNulls: false,
    showSymbol: showMarkers && !mini,
    symbol: "circle" as const,
    symbolSize: 5,
    lineStyle: { color: resolvedColor, width: mini ? 1.8 : 2.4 },
    itemStyle: { color: resolvedColor },
    emphasis: { focus: "series" as const, lineStyle: { width: 3 } },
    markPoint: anomalyPoints.length ? {
      symbol: "circle",
      label: { show: false },
      data: anomalyPoints,
    } : undefined,
    areaStyle: area ? {
      color: {
        type: "linear" as const,
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: resolvedColor + "30" },
          { offset: 1, color: resolvedColor + "00" },
        ],
      },
    } : undefined,
    markLine,
  };
  const option: EChartsOption = {
    backgroundColor: resolvedChartColors.plot,
    animation: false,
    grid: mini
      ? { left: 1, right: 1, top: 3, bottom: 1 }
      : { left: 62, right: 18, top: 12, bottom: 38, containLabel: true },
    dataZoom: enableZoom ? [
      {
        type: "inside",
        filterMode: "none",
        zoomOnMouseWheel: "ctrl",
        moveOnMouseWheel: false,
        moveOnMouseMove: true,
      },
    ] : undefined,
    tooltip: mini ? { show: false } : {
      trigger: type === "scatter" ? "item" : "axis",
      confine: true,
      backgroundColor: resolvedChartColors.tooltipBackground,
      borderColor: resolvedChartColors.tooltipBorder,
      borderWidth: 1,
      borderRadius: 9,
      padding: [10, 12],
      extraCssText: "box-shadow:0 14px 34px rgba(114,104,103,.18);",
      textStyle: { color: resolvedChartColors.tooltipText, fontFamily: chartFontFamily, fontSize: 12 },
      axisPointer: {
        type: "cross",
        snap: true,
        lineStyle: { color: resolvedChartColors.crosshair, type: "dashed", width: 1 },
        crossStyle: { color: resolvedChartColors.crosshair, type: "dashed", width: 1 },
      },
      formatter: (items: unknown) => {
        if (type === "scatter") {
          const item = items as {
            data?: { value: [number, number]; pointDate: string; pointLabel: string };
            marker?: string;
          };
          if (!item.data) return "";
          const value = item.data.value[1];
          const detail = item.data.pointLabel
            ? "<div style=\"margin-top:7px;color:" + resolvedChartColors.accent + "\">" + escapeHtml(item.data.pointLabel) + "</div>"
            : "";
          const method = transformLabel
            ? "<div style=\"margin-top:7px;color:" + resolvedChartColors.muted + ";font-size:11px\">تبدیل: " + escapeHtml(transformLabel) + "</div>"
            : "";
          const sample = Number.isFinite(effectiveSampleCount)
            ? "<div style=\"margin-top:4px;color:" + resolvedChartColors.muted + ";font-size:11px\">نمونهٔ مؤثر: " + formatNumber(effectiveSampleCount!, 0) + (Number.isFinite(sampleWindow) ? " · پنجره: " + formatNumber(sampleWindow!, 0) + " مشاهده" : "") + "</div>"
            : "";
          return "<div style=\"min-width:160px;text-align:right\"><b>" + (annualPeriod ? "سال " + item.data.pointDate.slice(0, 4) : formatDate(item.data.pointDate)) +
            "</b><div style=\"margin-top:7px\">" + (item.marker ?? "") + " " + escapeHtml(name) + ": <b>" +
            formatNumber(value, precision) + "</b> " + escapeHtml(unit) + "</div>" + method + sample + detail + "</div>";
        }

        const rows = items as Array<{
          dataIndex: number;
          marker: string;
          seriesName: string;
          axisValue?: string | number;
        }>;
        const indexedRow = rows.find((row) => Number.isInteger(row.dataIndex));
        const index = indexedRow?.dataIndex;
        const date = index === undefined ? undefined : dates[index];
        if (!date) return "";
        const point = primary.get(date);
        const comparisonPoint = secondary?.get(date);
        const values = [
          point ? {
            point,
            name,
            marker: rows.find((row) => row.seriesName === name)?.marker ?? "",
          } : null,
          comparisonPoint && comparison ? {
            point: comparisonPoint,
            name: comparison.name,
            marker: rows.find((row) => row.seriesName === comparison.name)?.marker ?? "",
          } : null,
        ].filter((row): row is NonNullable<typeof row> => row !== null);
        if (!values.length) return "";

        const dateLabel = annualPeriod ? "<b>سال " + date.slice(0, 4) + "</b>" : "<b>" + formatDate(date) + "</b><div style=\"color:" + resolvedChartColors.muted +
          ";font-size:11px;direction:ltr;text-align:right\">" + date + "</div>";
        const valueRows = values.map(({ point: valuePoint, name: valueName, marker }) => {
          const originalDate = valuePoint.sourceDate;
          const sourceLabel = originalDate && originalDate !== date
            ? "<div style=\"color:" + resolvedChartColors.muted + ";font-size:11px\">تاریخ مشاهده اصلی: " + formatDate(originalDate) + "</div>"
            : "";
          const provenance = hasProvenance
            ? "<div style=\"color:" + resolvedChartColors.muted + ";font-size:11px;margin-top:4px\">انتشار منبع: " +
              (valuePoint.sourcePublishedAt ? escapeHtml(formatTimestamp(valuePoint.sourcePublishedAt)) : "ثبت نشده") +
              "<br/>دریافت Econotes: " + (valuePoint.retrievedAt ? escapeHtml(formatTimestamp(valuePoint.retrievedAt)) : "نامشخص") +
              "</div>"
            : "";
          return "<div style=\"margin-top:7px\">" + marker + " " + escapeHtml(valueName) + ": <b>" +
            formatNumber(valuePoint.value, precision) + "</b> " + escapeHtml(unit) + sourceLabel + provenance + "</div>";
        }).join("");
        const symbol = point?.symbol
          ? "<div style=\"margin-top:7px;color:" + resolvedChartColors.accent + "\">" + escapeHtml(point.symbol) + "</div>"
          : "";
        const method = transformLabel
          ? "<div style=\"margin-top:8px;color:" + resolvedChartColors.muted + ";font-size:11px\">تبدیل: " + escapeHtml(transformLabel) + "</div>"
          : "";
        const sample = Number.isFinite(effectiveSampleCount)
          ? "<div style=\"margin-top:4px;color:" + resolvedChartColors.muted + ";font-size:11px\">نمونهٔ مؤثر: " + formatNumber(effectiveSampleCount!, 0) + (Number.isFinite(sampleWindow) ? " · پنجره: " + formatNumber(sampleWindow!, 0) + " مشاهده" : "") + "</div>"
          : "";
        return "<div style=\"min-width:170px;text-align:right\">" + dateLabel + valueRows + symbol + method + sample + "</div>";
      },
    },
    xAxis: {
      type: "time",
      boundaryGap: ["2%", "2%"],
      show: !mini,
      axisLine: { lineStyle: { color: resolvedChartColors.axis, width: 1 } },
      axisTick: { show: false },
      axisLabel: {
        color: resolvedChartColors.muted,
        fontFamily: chartFontFamily,
        fontSize: 10,
        formatter: (value: string | number) => annualPeriod ? String(new Date(value).getUTCFullYear()) : formatAxisDate(value, dateSpanDays),
        hideOverlap: true,
        margin: 12,
      },
      axisPointer: {
        label: {
          formatter: ({ value }) => annualPeriod ? String(new Date(value).getUTCFullYear()) : formatExactAxisDate(value),
        },
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      min: yAxisMin,
      max: yAxisMax,
      scale: !domain,
      show: !mini,
      name: mini || !unit ? undefined : unit,
      nameLocation: "end",
      nameGap: 9,
      nameTextStyle: { color: resolvedChartColors.muted, fontFamily: chartFontFamily, fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: resolvedChartColors.muted,
        fontFamily: chartFontFamily,
        fontSize: 10,
        margin: 9,
        formatter: (value: number) => Math.abs(value) >= 1e6
          ? formatNumber(value / 1e6, 1) + "م"
          : Math.abs(value) >= 1e3
            ? formatNumber(value / 1e3, 0) + "ه"
            : formatNumber(value, axisPrecision),
      },
      splitNumber: 4,
      splitLine: { lineStyle: { color: resolvedChartColors.grid, type: "solid", width: 1 } },
    },
    series: [
      mainSeries,
      ...(comparison ? [{
        name: comparison.name,
        type: "line" as const,
        data: linePoints(secondary),
        smooth: comparison.step ? false : (smooth ? 0.18 : false),
        step: comparison.step ? "end" as const : undefined,
        connectNulls: false,
        showSymbol: false,
        symbol: "circle" as const,
        symbolSize: 5,
        lineStyle: { color: resolvedComparisonColor, width: 2.1, type: "dashed" as const },
        itemStyle: { color: resolvedComparisonColor },
        emphasis: { focus: "series" as const, lineStyle: { width: 2.8 } },
      }] : []),
    ],
  };

  useEffect(() => {
    const instance = chartRef.current;
    if (!syncGroup || !instance) return;
    const group = chartGroups.get(syncGroup) ?? new Set<EChartsType>();
    group.add(instance);
    chartGroups.set(syncGroup, group);
    return () => {
      group.delete(instance);
      if (!group.size) chartGroups.delete(syncGroup);
    };
  }, [syncGroup]);

  if (!visible.length) {
    const emptyDetail = Number.isFinite(sampleWindow)
      ? `این سنجه با پنجرهٔ ${formatNumber(sampleWindow!, 0)} مشاهده محاسبه می‌شود؛ در بازهٔ انتخاب‌شده نمونهٔ کافی نداریم.`
      : "بازهٔ دیگری را امتحان کنید یا پوشش منبع را در شناسنامهٔ شاخص ببینید.";
    return <div className={mini ? "chart-placeholder" : "chart-empty"} style={{ height }} role="status" aria-live="polite">
      {mini ? "" : <div className="chart-empty-content">
        <span className="chart-empty-mark" aria-hidden="true"><Database size={17} strokeWidth={1.8} /></span>
        <code>insufficient_data</code>
        <strong>دادهٔ کافی برای این نمودار وجود ندارد.</strong>
        <small>{emptyDetail}</small>
      </div>}
    </div>;
  }

  const onChartReady = (instance: EChartsType) => {
    chartRef.current = instance;
    if (!syncGroup) return;
    const group = chartGroups.get(syncGroup) ?? new Set<EChartsType>();
    group.add(instance);
    chartGroups.set(syncGroup, group);
  };

  const changeZoom = (direction: "in" | "out" | "reset") => {
    const instance = chartRef.current;
    if (!instance || !enableZoom) return;
    if (direction === "reset") {
      instance.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
      return;
    }

    const current = instance.getOption().dataZoom;
    const zoom = Array.isArray(current) ? current[0] : undefined;
    const start = typeof zoom?.start === "number" ? zoom.start : 0;
    const end = typeof zoom?.end === "number" ? zoom.end : 100;
    const width = end - start;
    const nextWidth = direction === "in" ? Math.max(8, width * 0.8) : Math.min(100, width * 1.25);
    const center = (start + end) / 2;
    const nextStart = Math.max(0, Math.min(100 - nextWidth, center - nextWidth / 2));
    instance.dispatchAction({ type: "dataZoom", start: nextStart, end: nextStart + nextWidth });
  };

  const syncEvent = (kind: "datazoom" | "updateAxisPointer", value: unknown) => {
    const source = chartRef.current;
    if (!syncGroup || !source || synchronizingCharts.has(source)) return;
    const peers = chartGroups.get(syncGroup);
    if (!peers) return;
    const event = value as {
      start?: number;
      end?: number;
      startValue?: string | number;
      endValue?: string | number;
      dataIndex?: number;
      currTrigger?: string;
      batch?: Array<{ start?: number; end?: number; startValue?: string | number; endValue?: string | number }>;
      axesInfo?: Array<{ axisDim?: string; value?: string | number; seriesDataIndices?: Array<{ dataIndex?: number }> }>;
    };
    let action: Payload;
    if (kind === "datazoom") {
      const range = event.batch?.[0] ?? event;
      if (typeof range.start !== "number" || typeof range.end !== "number") return;
      action = { type: "dataZoom", start: range.start, end: range.end, escapeConnect: true };
    } else {
      const axis = event.axesInfo?.find((item) => item.axisDim === "x") ?? event.axesInfo?.[0];
      const axisIndex = axis?.seriesDataIndices?.[0]?.dataIndex;
      const axisDate = axis?.value === undefined
        ? undefined
        : typeof axis.value === "number"
          ? new Date(axis.value).toISOString().slice(0, 10)
          : String(axis.value).slice(0, 10);
      const valueIndex = axisDate === undefined ? -1 : dates.indexOf(axisDate);
      const dataIndex = axisIndex ?? (valueIndex >= 0 ? valueIndex : event.dataIndex);
      if (event.currTrigger === "leave") {
        action = { type: "updateAxisPointer", currTrigger: "leave", escapeConnect: true };
      } else if (typeof dataIndex === "number" && dataIndex >= 0) {
        action = { type: "updateAxisPointer", seriesIndex: 0, dataIndex, currTrigger: "mousemove", escapeConnect: true };
      } else return;
    }
    for (const peer of peers) {
      if (peer === source || peer.isDisposed()) continue;
      synchronizingCharts.add(peer);
      peer.dispatchAction(action);
      synchronizingCharts.delete(peer);
    }
  };

  const onEvents = syncGroup ? {
    datazoom: (event: unknown) => syncEvent("datazoom", event),
    updateAxisPointer: (event: unknown) => syncEvent("updateAxisPointer", event),
  } : undefined;
  const firstPoint = visible[0];
  const latestPoint = visible.at(-1)!;
  const chartKind = type === "scatter" ? "پراکندگی" : type === "bar" ? "ستونی زمانی" : "زمانی";
  const ariaLabel = name + "؛ نمودار " + chartKind +
    (unit ? "؛ واحد " + unit : "") + "؛ از " + (annualPeriod ? firstPoint.date.slice(0, 4) : formatDate(firstPoint.date)) + " تا " + (annualPeriod ? latestPoint.date.slice(0, 4) : formatDate(latestPoint.date)) +
    "؛ آخرین مقدار " + formatNumber(latestPoint.value, precision) + (unit ? " " + unit : "") +
    (comparison && comparisonVisible?.length
      ? "؛ همراه با " + comparison.name + " تا " + formatDate(comparisonVisible.at(-1)!.date)
      : "") +
    (baselineLabel ? "؛ " + baselineLabel : "");

  return <div className={styles.shell}>
    {!mini && enableZoom && showToolbar && <div className={styles.chartToolbar} role="group" aria-label="کنترل بازهٔ نمودار">
      <span className={styles.toolbarLabel}>بازهٔ دید</span>
      <div className={styles.toolbarGroup}>
        <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("in")} title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی نمودار"><ZoomIn size={15} aria-hidden="true" /><span>نزدیک‌تر</span></button>
        <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("out")} title="کوچک‌نمایی" aria-label="کوچک‌نمایی نمودار"><ZoomOut size={15} aria-hidden="true" /><span>دورتر</span></button>
        <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("reset")} title="نمایش تمام بازه" aria-label="بازنشانی بازهٔ نمودار"><RotateCcw size={14} aria-hidden="true" /><span>کل بازه</span></button>
      </div>
      <span className={styles.toolbarHint}><kbd>Ctrl</kbd> + اسکرول · کشیدن برای جابه‌جایی</span>
    </div>}
    {!mini && (comparison || usableReferenceLine !== undefined || eventDates.length > 0 || events.length > 0 || anomalies.length > 0) && <div className={styles.legend} role="list" aria-label="راهنمای نمودار">
      <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke} style={{ "--legend-color": resolvedColor } as CSSProperties} />
        {name}
      </span>
      {comparison && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendStrokeDashed} style={{ "--legend-color": resolvedComparisonColor } as CSSProperties} />
        {comparison.name}
      </span>}
      {usableReferenceLine !== undefined && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendReference} />
        {baselineLabel}
      </span>}
      {(eventDates.length > 0 || events.length > 0) && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendEvent} />
        رویداد منبع‌دار
      </span>}
      {anomalies.length > 0 && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendAnomaly} />
        ناهنجاری آماری · توصیفی · {formatNumber(anomalyMarks.length)} مورد
      </span>}
    </div>}
    <div className={styles.plot} role={mini ? undefined : "img"} aria-label={mini ? undefined : ariaLabel}>
      <ReactECharts
        option={option}
        notMerge
        lazyUpdate
        onChartReady={onChartReady}
        onEvents={onEvents}
        style={{ height, width: "100%" }}
      />
    </div>
    {!mini && showDataTable && <details className={styles.dataTableDisclosure}>
      <summary>جدول دادهٔ نمودار</summary>
      <div className={styles.dataTableMeta}>
        {dataTableTruncated ? `آخرین ${formatNumber(dataTableRows.length)} مشاهده از ${formatNumber(dataTableDates.length)}` : `${formatNumber(dataTableRows.length)} مشاهده`}
        {unit ? ` · واحد: ${unit}` : ""}
      </div>
      <div className={styles.dataTableWrap}>
        <table className={styles.dataTable}>
          <caption>{name} · دادهٔ قابل خواندن و کپی</caption>
          <thead><tr><th scope="col">تاریخ</th><th scope="col">{name}</th>{comparison && <th scope="col">{comparison.name}</th>}</tr></thead>
          <tbody>{dataTableRows.map((date) => {
            const primaryPoint = primary.get(date);
            const secondaryPoint = secondary?.get(date);
            return <tr key={date}>
              <th scope="row"><time dateTime={date}>{annualPeriod ? date.slice(0, 4) : formatDate(date)}</time></th>
              <td>{primaryPoint ? formatNumber(primaryPoint.value, precision) : "—"}</td>
              {comparison && <td>{secondaryPoint ? formatNumber(secondaryPoint.value, precision) : "—"}</td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
    </details>}
  </div>;
}

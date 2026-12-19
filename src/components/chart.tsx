"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import type { EChartsOption, EChartsType, Payload } from "echarts";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { alignEventAnnotations, scatterChartData, type EventAnnotation } from "@/lib/analytics";
import type { Point } from "@/lib/data";
import { formatDate, formatNumber } from "@/lib/data";
import { chartColors } from "@/lib/theme";
import styles from "./chart.module.css";

const ReactECharts = dynamic(() => import("echarts-for-react"), { ssr: false });
const chartGroups = new Map<string, Set<EChartsType>>();
const synchronizingCharts = new WeakSet<EChartsType>();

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
  domain,
  referenceLine,
  referenceLabel,
  type = "line",
  sharedDates,
  syncGroup,
  smooth = false,
  showToolbar = true,
  precision = 2,
  axisPrecision = 1,
}: Props) {
  const chartRef = useRef<EChartsType | null>(null);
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
  const enableZoom = !mini && dates.length > 1 && (type === "line" || visible.length >= 30);

  const markLineData = [
    ...(usableReferenceLine === undefined ? [] : [{
      name: baselineLabel,
      yAxis: usableReferenceLine,
      lineStyle: { color: chartColors.reference, type: "dashed" as const, width: 1, opacity: 0.85 },
      label: { show: false },
      tooltip: { show: false },
    }]),
    ...(!mini && type !== "scatter" ? [
      ...marks.map((date) => ({
        name: "رویداد · " + formatDate(date),
        xAxis: date,
        lineStyle: { color: chartColors.event, type: "dotted" as const, width: 1, opacity: 0.62 },
        label: { show: false },
      })),
      ...eventMarks.map((event) => ({
        name: event.title + " · " + formatDate(event.date) + " · " + event.category,
        xAxis: event.chartDate,
        lineStyle: { color: chartColors.event, type: "dotted" as const, width: 1.1, opacity: 0.75 },
        label: { show: false },
      })),
    ] : []),
  ];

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
    itemStyle: { color, borderColor: chartColors.plot, borderWidth: 1.5 },
    emphasis: { focus: "series" as const, scale: true, itemStyle: { borderColor: chartColors.text, borderWidth: 2 } },
    markLine,
  } : type === "bar" ? {
    name,
    type: "bar" as const,
    data: linePoints(primary),
    encode: { x: 0, y: 1 },
    barMinWidth: 2,
    barMaxWidth: 14,
    barGap: "10%",
    itemStyle: { color, borderRadius: [2, 2, 0, 0] },
    emphasis: { focus: "series" as const, itemStyle: { opacity: 0.82 } },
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
    lineStyle: { color, width: mini ? 1.8 : 2.4 },
    itemStyle: { color },
    emphasis: { focus: "series" as const, lineStyle: { width: 3 } },
    areaStyle: area ? {
      color: {
        type: "linear" as const,
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: color + "30" },
          { offset: 1, color: color + "00" },
        ],
      },
    } : undefined,
    markLine,
  };
  const option: EChartsOption = {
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
      backgroundColor: chartColors.tooltipBackground,
      borderColor: chartColors.tooltipBorder,
      borderWidth: 1,
      borderRadius: 9,
      padding: [10, 12],
      extraCssText: "box-shadow:0 12px 30px rgba(4,18,25,.28);",
      textStyle: { color: chartColors.tooltipText, fontFamily: "Vazirmatn", fontSize: 12 },
      axisPointer: {
        type: "cross",
        snap: true,
        lineStyle: { color: chartColors.crosshair, type: "dashed", width: 1 },
        crossStyle: { color: chartColors.crosshair, type: "dashed", width: 1 },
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
            ? "<div style=\"margin-top:7px;color:" + chartColors.accent + "\">" + escapeHtml(item.data.pointLabel) + "</div>"
            : "";
          return "<div style=\"min-width:160px;text-align:right\"><b>" + formatDate(item.data.pointDate) +
            "</b><div style=\"margin-top:7px\">" + (item.marker ?? "") + " " + escapeHtml(name) + ": <b>" +
            formatNumber(value, precision) + "</b> " + escapeHtml(unit) + "</div>" + detail + "</div>";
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

        const dateLabel = "<b>" + formatDate(date) + "</b><div style=\"color:" + chartColors.muted +
          ";font-size:11px;direction:ltr;text-align:right\">" + date + "</div>";
        const valueRows = values.map(({ point: valuePoint, name: valueName, marker }) => {
          const originalDate = valuePoint.sourceDate;
          const sourceLabel = originalDate && originalDate !== date
            ? "<div style=\"color:" + chartColors.muted + ";font-size:11px\">تاریخ مشاهده اصلی: " + formatDate(originalDate) + "</div>"
            : "";
          const provenance = hasProvenance
            ? "<div style=\"color:" + chartColors.muted + ";font-size:11px;margin-top:4px\">انتشار منبع: " +
              (valuePoint.sourcePublishedAt ? escapeHtml(formatTimestamp(valuePoint.sourcePublishedAt)) : "ثبت نشده") +
              "<br/>دریافت Econotes: " + (valuePoint.retrievedAt ? escapeHtml(formatTimestamp(valuePoint.retrievedAt)) : "نامشخص") +
              "</div>"
            : "";
          return "<div style=\"margin-top:7px\">" + marker + " " + escapeHtml(valueName) + ": <b>" +
            formatNumber(valuePoint.value, precision) + "</b> " + escapeHtml(unit) + sourceLabel + provenance + "</div>";
        }).join("");
        const symbol = point?.symbol
          ? "<div style=\"margin-top:7px;color:" + chartColors.accent + "\">" + escapeHtml(point.symbol) + "</div>"
          : "";
        return "<div style=\"min-width:170px;text-align:right\">" + dateLabel + valueRows + symbol + "</div>";
      },
    },
    xAxis: {
      type: "time",
      boundaryGap: ["2%", "2%"],
      show: !mini,
      axisLine: { lineStyle: { color: chartColors.axis, width: 1 } },
      axisTick: { show: false },
      axisLabel: {
        color: chartColors.muted,
        fontFamily: "Vazirmatn",
        fontSize: 10,
        formatter: (value: string | number) => formatAxisDate(value, dateSpanDays),
        hideOverlap: true,
        margin: 12,
      },
      axisPointer: {
        label: {
          formatter: ({ value }) => formatExactAxisDate(value),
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
      nameTextStyle: { color: chartColors.muted, fontFamily: "Vazirmatn", fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: chartColors.muted,
        fontFamily: "Vazirmatn",
        fontSize: 10,
        margin: 9,
        formatter: (value: number) => Math.abs(value) >= 1e6
          ? formatNumber(value / 1e6, 1) + "م"
          : Math.abs(value) >= 1e3
            ? formatNumber(value / 1e3, 0) + "ه"
            : formatNumber(value, axisPrecision),
      },
      splitNumber: 4,
      splitLine: { lineStyle: { color: chartColors.grid, type: "solid", width: 1 } },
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
        lineStyle: { color: comparison.color, width: 2.1, type: "dashed" as const },
        itemStyle: { color: comparison.color },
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
    return <div className={mini ? "chart-placeholder" : "chart-empty"} style={{ height }} role="status">
      {mini ? "" : "داده کافی برای این نمودار وجود ندارد."}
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
    (unit ? "؛ واحد " + unit : "") + "؛ از " + formatDate(firstPoint.date) + " تا " + formatDate(latestPoint.date) +
    "؛ آخرین مقدار " + formatNumber(latestPoint.value, precision) + (unit ? " " + unit : "") +
    (comparison && comparisonVisible?.length
      ? "؛ همراه با " + comparison.name + " تا " + formatDate(comparisonVisible.at(-1)!.date)
      : "") +
    (baselineLabel ? "؛ " + baselineLabel : "");

  return <div className={styles.shell}>
    {!mini && enableZoom && showToolbar && <div className={styles.chartToolbar} role="group" aria-label="کنترل بازهٔ نمودار">
      <span className={styles.toolbarLabel}>بازهٔ دید</span>
      <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("in")} title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی نمودار"><ZoomIn size={16} aria-hidden="true" /></button>
      <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("out")} title="کوچک‌نمایی" aria-label="کوچک‌نمایی نمودار"><ZoomOut size={16} aria-hidden="true" /></button>
      <button type="button" className={styles.toolbarButton} onClick={() => changeZoom("reset")} title="نمایش تمام بازه" aria-label="بازنشانی بازهٔ نمودار"><RotateCcw size={14} aria-hidden="true" /></button>
      <span className={styles.toolbarHint}>Ctrl + اسکرول · کشیدن برای جابه‌جایی</span>
    </div>}
    {!mini && (comparison || usableReferenceLine !== undefined) && <div className={styles.legend} role="list" aria-label="راهنمای نمودار">
      <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke} style={{ "--legend-color": color } as CSSProperties} />
        {name}
      </span>
      {comparison && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendStrokeDashed} style={{ "--legend-color": comparison.color } as CSSProperties} />
        {comparison.name}
      </span>}
      {usableReferenceLine !== undefined && <span className={styles.legendItem} role="listitem">
        <i className={styles.legendStroke + " " + styles.legendReference} />
        {baselineLabel}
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
  </div>;
}

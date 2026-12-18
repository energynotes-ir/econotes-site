"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import type { EChartsOption, EChartsType, Payload } from "echarts";
import { alignEventAnnotations, scatterChartData, type EventAnnotation } from "@/lib/analytics";
import type { Point } from "@/lib/data";
import { formatDate, formatNumber } from "@/lib/data";
import { themeColors } from "@/lib/theme";

const ReactECharts = dynamic(() => import("echarts-for-react"), { ssr: false });
const chartGroups = new Map<string, Set<EChartsType>>();
const synchronizingCharts = new WeakSet<EChartsType>();
function formatTimestamp(timestamp: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(timestamp)) return formatDate(timestamp);
  const value = new Date(timestamp);
  if (!Number.isFinite(value.getTime())) return timestamp;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
  }).format(value);
}

type Props = {
  points: Point[];
  color?: string;
  height?: number;
  mini?: boolean;
  area?: boolean;
  unit?: string;
  step?: boolean;
  comparison?: { points: Point[]; name: string; color: string; step?: boolean };
  eventDates?: string[];
  events?: EventAnnotation[];
  domain?: [number, number];
  type?: "line" | "scatter";
  sharedDates?: string[];
  syncGroup?: string;
  smooth?: boolean;
};

export default function Chart({ points, color = themeColors.primary, height = 300, mini = false, area = true, unit = "", step = false, comparison, eventDates = [], events = [], domain, type = "line", sharedDates, syncGroup, smooth = true }: Props) {
  const chartRef = useRef<EChartsType | null>(null);
  const visible = points.filter((p) => Number.isFinite(p.value));
  const primary = new Map(visible.map((point) => [point.date, point]));
  const secondary = comparison ? new Map(comparison.points.filter((p) => Number.isFinite(p.value)).map((p) => [p.date, p])) : null;
  const hasProvenance = [...points, ...(comparison?.points ?? [])].some((point) => point.sourcePublishedAt || point.retrievedAt);
  const dates = sharedDates ?? [...new Set([...points, ...(comparison?.points ?? [])].map((point) => point.date))].sort();
  const marks = eventDates.map((date) => dates.find((d) => d >= date)).filter((date): date is string => Boolean(date)).map((date) => ({ xAxis: date }));
  const eventMarks = alignEventAnnotations(events, dates).map((event) => ({
    name: `${event.title} · ${formatDate(event.date)} · ${event.category}`,
    xAxis: event.chartDate,
    lineStyle: { color: themeColors.accent, type: "dotted" as const, width: 1.5, opacity: 0.85 },
  }));
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
  const option: EChartsOption = {
    animation: false,
    grid: mini ? { left: 1, right: 1, top: 3, bottom: 1 } : { left: 68, right: 22, top: 24, bottom: 68 },
    dataZoom: !mini && dates.length > 1 ? [
      {
        type: "inside", filterMode: "none", zoomOnMouseWheel: false,
        moveOnMouseWheel: false, moveOnMouseMove: true,
      },
      {
        type: "slider", filterMode: "none", height: 16, bottom: 10,
        backgroundColor: "#EEF2F7", borderColor: "transparent", borderRadius: 7,
        fillerColor: "#3B82F61A", showDataShadow: true, showDetail: false,
        brushSelect: false, moveHandleSize: 0,
        dataBackground: {
          lineStyle: { color: "#94A3B8", width: 1, opacity: 0.35 },
          areaStyle: { color: "#CBD5E1", opacity: 0.35 },
        },
        selectedDataBackground: {
          lineStyle: { color: "#3B82F6", width: 1, opacity: 0.65 },
          areaStyle: { color: "#BFDBFE", opacity: 0.5 },
        },
        handleIcon: "path://M8 0A8 8 0 1 0 8 16A8 8 0 1 0 8 0Z",
        handleSize: 20,
        handleStyle: {
          color: "#FFFFFF", borderColor: "#2563EB", borderWidth: 1.5,
          shadowBlur: 4, shadowColor: "#1E40AF30", shadowOffsetY: 1,
        },
        emphasis: { handleStyle: { color: "#FFFFFF", borderColor: "#1D4ED8", borderWidth: 2, shadowBlur: 6, shadowColor: "#1E40AF40" } },
      },
    ] : undefined,
    tooltip: mini ? { show: false } : {
      trigger: type === "scatter" ? "item" : "axis", confine: true, backgroundColor: "#FFFFFF", borderColor: themeColors.border, textStyle: { color: themeColors.text, fontFamily: "Vazirmatn", fontSize: 12 },
      axisPointer: { type: "cross", lineStyle: { color: "#94A3B8", type: "dashed" } },
      formatter: (items: unknown) => {
        if (type === "scatter") {
          const item = items as { data?: { value: [number, number]; pointDate: string; pointLabel: string }; marker?: string };
          if (!item.data) return "";
          const [, value] = item.data.value;
          const date = item.data.pointDate;
          return `<div style="min-width:145px;text-align:right"><b>${formatDate(date)}</b><div style="margin-top:7px">${item.marker ?? ""} ${formatNumber(value, 2)} ${escapeHtml(unit)}</div>${item.data.pointLabel ? `<div style="margin-top:7px;color:${themeColors.accent}">${escapeHtml(item.data.pointLabel)}</div>` : ""}</div>`;
        }
        const rows = items as Array<{ dataIndex: number; marker: string; seriesName: string }>;
        const index = rows[0]?.dataIndex;
        const date = index === undefined ? undefined : dates[index];
        if (!date) return "";
        const p = primary.get(date);
        const comparisonPoint = secondary?.get(date);
        const values = [
          p ? { point: p, name: "مقدار", color, marker: rows.find((row) => row.seriesName === "مقدار")?.marker ?? "" } : null,
          comparisonPoint && comparison ? { point: comparisonPoint, name: comparison.name, color: comparison.color, marker: rows.find((row) => row.seriesName === comparison.name)?.marker ?? "" } : null,
        ].filter((row): row is NonNullable<typeof row> => row !== null);
        if (!values.length) return "";
        return `<div style="min-width:145px;text-align:right"><b>${formatDate(date)}</b><div style="color:${themeColors.muted};font-size:11px;direction:ltr;text-align:right">${date}</div>${values.map(({ point, name, marker }) => {
          const sourcePoint = point;
          const originalDate = sourcePoint?.sourceDate;
          const sourceLabel = originalDate && originalDate !== date
            ? `<div style="color:${themeColors.muted};font-size:11px">تاریخ مشاهده اصلی: ${formatDate(originalDate)}</div>` : "";
          const provenance = hasProvenance
            ? `<div style="color:${themeColors.muted};font-size:11px;margin-top:4px">انتشار منبع: ${point.sourcePublishedAt ? escapeHtml(formatTimestamp(point.sourcePublishedAt)) : "ثبت نشده"}<br/>دریافت Econotes: ${point.retrievedAt ? escapeHtml(formatTimestamp(point.retrievedAt)) : "نامشخص"}</div>`
            : "";
          return `<div style="margin-top:7px">${marker} ${escapeHtml(name)}: <b>${formatNumber(point.value, 2)}</b> ${escapeHtml(unit)}${sourceLabel}${provenance}</div>`;
        }).join("")}${p?.symbol ? `<div style="margin-top:7px;color:${themeColors.accent}">${escapeHtml(p.symbol)}</div>` : ""}</div>`;
      },
    },
    xAxis: { ...(type === "scatter" ? { type: "time" as const, boundaryGap: ["2%", "2%"] as [string, string] } : { type: "category" as const, boundaryGap: false, data: dates }), show: !mini, axisLine: { lineStyle: { color: themeColors.border } }, axisTick: { show: false }, axisLabel: { color: themeColors.muted, fontFamily: "Vazirmatn", formatter: (date: string | number) => { try { return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(typeof date === "number" ? date : `${date}T00:00:00Z`)); } catch { return String(date); } }, hideOverlap: true, margin: 14 }, splitLine: { show: false } },
    yAxis: { type: "value", min: domain?.[0], max: domain?.[1], scale: !domain, show: !mini, axisLabel: { color: themeColors.muted, fontFamily: "Vazirmatn", formatter: (v: number) => Math.abs(v) >= 1e6 ? `${formatNumber(v / 1e6, 1)}م` : Math.abs(v) >= 1e3 ? `${formatNumber(v / 1e3, 0)}ه` : formatNumber(v, 1) }, splitLine: { lineStyle: { color: themeColors.grid, type: "dashed" } } },
    series: [
      { name: "مقدار", type, data: type === "scatter" ? scatterChartData(points) : dates.map((date) => primary.get(date)?.value ?? null), smooth: smooth && type === "line" && !step ? 0.18 : undefined, step: step ? "end" : undefined, showSymbol: type === "scatter" ? true : false, symbol: "circle", symbolSize: type === "scatter" ? 8 : 4, lineStyle: { color, width: type === "scatter" ? 0 : mini ? 2 : 2.6 }, itemStyle: { color }, areaStyle: type === "line" && area ? { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${color}39` }, { offset: 1, color: `${color}00` }] } } : undefined, markLine: mini || type === "scatter" || (!marks.length && !eventMarks.length) ? undefined : { silent: false, tooltip: { show: true, trigger: "item" }, symbol: ["none", "none"], label: { show: false }, lineStyle: { color: themeColors.accent, type: "dashed", opacity: 0.72 }, data: [...marks, ...eventMarks] } },
      ...(comparison ? [{ name: comparison.name, type: "line" as const, data: dates.map((date) => secondary?.get(date)?.value ?? null), smooth: comparison.step ? false : 0.18, step: comparison.step ? "end" as const : undefined, showSymbol: false, lineStyle: { color: comparison.color, width: 2 }, itemStyle: { color: comparison.color } }] : []),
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
  if (!visible.length) return <div className={mini ? "chart-placeholder" : "chart-empty"} style={{ height }} role="status">{mini ? "" : "داده کافی برای این نمودار وجود ندارد."}</div>;
  const onChartReady = syncGroup ? (instance: EChartsType) => {
    chartRef.current = instance;
    const group = chartGroups.get(syncGroup) ?? new Set<EChartsType>();
    group.add(instance);
    chartGroups.set(syncGroup, group);
  } : undefined;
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
      const valueIndex = axis?.value === undefined ? -1 : dates.indexOf(String(axis.value));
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
  return <>
    <div role={mini ? undefined : "img"} aria-label={mini ? undefined : `نمودار ${unit}؛ ${formatDate(dates[0])} تا ${formatDate(dates.at(-1)!)}`}><ReactECharts option={option} notMerge lazyUpdate onChartReady={onChartReady} onEvents={onEvents} style={{ height, width: "100%" }} /></div>
  </>;
}

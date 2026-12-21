"use client";

import { useCallback, useEffect, useState } from "react";
import { groups, palette, shortTitles, sources, type Series } from "./data";
import { apiUrl, staticDataMode } from "./api";
import { missingPilotSeries } from "./phase0-trust";

type ApiPoint = {
  date: string;
  value: number;
  symbol?: string;
  source_record_id?: string | null;
  source_published_at?: string | null;
  retrieved_at?: string | null;
};
type Bundle = {
  series: { id: string; title: string; description: string; group_id: string; unit: string; frequency: Series["frequency"]; source_id: string; last_checked_at?: string; parent_id?: string; next_confirmed_release?: { period: string; scheduled_at: string; verified_at: string } };
  points: ApiPoint[];
};

export function useSeries() {
  const [series, setSeries] = useState<Series[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [snapshotAt, setSnapshotAt] = useState<string | null>(null);
  const [snapshotId, setSnapshotId] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => {
    setLoading(true);
    setVersion((value) => value + 1);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(apiUrl("dashboard-data?limit=20000"), { signal: controller.signal });
        if (!response.ok) throw new Error("catalog");
        const { items, static_snapshot_at, static_snapshot_id } = await response.json() as { items: Bundle[]; static_snapshot_at?: string; static_snapshot_id?: string };
        if (controller.signal.aborted) return;
        const available = items.flatMap(({ series: meta, points: rawPoints }, index) => {
          const points = rawPoints.filter((p) => Number.isFinite(p.value)).map((point) => ({
            date: point.date,
            value: point.value,
            ...(point.symbol ? { symbol: point.symbol } : {}),
            sourceRecordId: point.source_record_id,
            sourcePublishedAt: point.source_published_at,
            retrievedAt: point.retrieved_at,
          }));
          if (!points.length || !(meta.group_id in groups)) return [];
          const id = meta.id === "usd-free-wallex" ? "usd-free" : meta.id;
          return [{ id, title: meta.title, shortTitle: shortTitles[id] ?? meta.title,
            group: meta.group_id as Series["group"], unit: meta.unit, frequency: meta.frequency,
            source: sources[meta.source_id] ?? (meta.source_id.startsWith("cbi-tsd") ? "بانک مرکزی · TSD" : meta.source_id),
            description: meta.description, color: palette[index % palette.length], points,
            parent: meta.parent_id, lastCheckedAt: meta.last_checked_at,
            nextRelease: meta.next_confirmed_release && {
              period: meta.next_confirmed_release.period,
              scheduledAt: meta.next_confirmed_release.scheduled_at,
              verifiedAt: meta.next_confirmed_release.verified_at,
            },
            isDemo: false } satisfies Series];
        });
        setSeries(available);
        setSnapshotAt(static_snapshot_at ?? null);
        setSnapshotId(static_snapshot_id && /^sha256:[a-f0-9]{64}$/.test(static_snapshot_id) ? static_snapshot_id : null);
        setMissing(missingPilotSeries(available));
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("خطای بارگذاری داده. دوباره تلاش کنید. داده‌های قبلی، اگر موجود باشند، همچنان نمایش داده می‌شوند.");
      } finally {
        if (!controller.signal.aborted) {
          setCheckedAt(Date.now());
          setLoading(false);
        }
      }
    }
    void load();
    const interval = staticDataMode ? undefined : setInterval(refresh, 300_000);
    return () => { controller.abort(); if (interval) clearInterval(interval); };
  }, [version, refresh]);
  return { series, loading, error, missing, refresh, snapshotAt, snapshotId, checkedAt };
}

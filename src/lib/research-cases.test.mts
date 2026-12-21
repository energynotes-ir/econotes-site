import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
import type { Series } from "./data.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.(?:[cm]?js|[cm]?ts|json|node)$/.test(specifier)) {
      try { return nextResolve(`${specifier}.ts`, context); } catch { /* fall through to Node's resolver */ }
    }
    return nextResolve(specifier, context);
  },
});

const { quarterlyCpiCase, sharedSessionCase } = await import("./research-cases.ts");
const { researchCaseCsvRows, researchCaseManifest } = await import("./research-case-exports.ts");
const { dailyCaseDiagnostics } = await import("./research-case-diagnostics.ts");
const { withinVisibleDates } = await import("./date-range.ts");
const { periodPoints, seriesCsvRows } = await import("./data.ts");

function makeSeries(id: string, points: Series["points"]): Series {
  return {
    id, title: id, shortTitle: id, group: "markets", unit: "index", frequency: "daily",
    source: "test source", description: "test fixture", color: "#000000", points,
  };
}

test("derived charts respect both visible date boundaries and empty selections", () => {
  const points = ["2025-01-01", "2025-02-01", "2025-03-01", "2025-04-01"].map((date, index) => ({ date, value: index }));
  assert.deepEqual(withinVisibleDates(points, points.slice(1, 3)), points.slice(1, 3));
  assert.deepEqual(withinVisibleDates(points, []), []);
  assert.deepEqual(withinVisibleDates(points, [{ date: "2025-05-01" }]), []);
});

test("series CSV preserves the selected observations and their source records", () => {
  const item = makeSeries("example", [
    { date: "2025-01-01", value: 10 },
    { date: "2025-02-01", value: 12, sourceRecordId: "record-2", sourcePublishedAt: "2025-02-02T00:00:00Z", retrievedAt: "2025-02-03T00:00:00Z" },
  ]);
  const rows = seriesCsvRows(item, item.points.slice(1), "بازهٔ دلخواه", "sha256:fixture");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].slice(-2), ["source_record_id", "dataset_snapshot_id"]);
  assert.deepEqual(rows[1].slice(-4), ["2025-02-02T00:00:00Z", "2025-02-03T00:00:00Z", "record-2", "sha256:fixture"]);
  assert.equal(rows[1][2], "2025-02-01");
  assert.equal(rows[1][7], "بازهٔ دلخواه");
});

test("calendar ranges clamp month ends consistently for series and research cases", () => {
  const points = [
    { date: "2024-02-28", value: 90 },
    { date: "2024-02-29", value: 100 },
    { date: "2024-03-31", value: 110 },
  ];
  const left = makeSeries("left", points);
  const right = makeSeries("right", points);

  assert.deepEqual(periodPoints(points, 1).map((point) => point.date), ["2024-02-29", "2024-03-31"]);
  assert.deepEqual(sharedSessionCase(left, right, 1).leftLevels.map((point) => point.date), ["2024-02-29", "2024-03-31"]);
  assert.deepEqual(quarterlyCpiCase(left, right, 1).leftLevels.map((point) => point.date), ["2024-02-29", "2024-03-31"]);
  assert.deepEqual(periodPoints([{ date: "2023-02-28", value: 1 }, { date: "2024-02-29", value: 2 }], 12).map((point) => point.date), ["2023-02-28", "2024-02-29"]);
});

test("daily case uses exact shared dates and measures changes across the true interval", () => {
  const left = makeSeries("left", [
    { date: "2026-01-01", value: 100, sourceRecordId: "l-1", sourcePublishedAt: "2026-01-01T08:00:00Z", retrievedAt: "2026-01-01T08:02:00Z" },
    { date: "2026-01-03", value: 110 },
    { date: "2026-01-07", value: 121, sourceRecordId: "l-7", sourcePublishedAt: "2026-01-07T08:00:00Z", retrievedAt: "2026-01-07T08:02:00Z" },
  ]);
  const right = makeSeries("right", [
    { date: "2026-01-01", value: 100, sourceRecordId: "r-1", sourcePublishedAt: "2026-01-01T09:00:00Z", retrievedAt: "2026-01-01T09:02:00Z" },
    { date: "2026-01-05", value: 200 },
    { date: "2026-01-07", value: 110, sourceRecordId: "r-7", sourcePublishedAt: "2026-01-07T09:00:00Z", retrievedAt: "2026-01-07T09:02:00Z" },
  ]);

  const result = sharedSessionCase(left, right, null);

  assert.deepEqual(result.leftLevels.map((point) => point.date), ["2026-01-01", "2026-01-07"]);
  assert.equal(result.observations.length, 1);
  assert.equal(result.observations[0].intervalDays, 6);
  assert.equal(result.observations[0].leftChange, Math.log(1.21) * 100);
  assert.equal(result.observations[0].rightChange, Math.log(1.1) * 100);
  assert.equal(result.observations[0].previousDate, "2026-01-01");

  const csv = researchCaseCsvRows("usd-tedpix", result, left, right);
  assert.equal(csv.length, result.observations.length + 1);
  assert.deepEqual(csv[0].slice(0, 14), ["period_start", "period_end", "interval_days", "usd_toman_previous", "usd_toman_current", "tedpix_previous", "tedpix_current", "usd_log_return_pct", "tedpix_log_return_pct", "rolling_correlation_60", "usd_previous_source_record_id", "usd_current_source_record_id", "tedpix_previous_source_record_id", "tedpix_current_source_record_id"]);
  assert.deepEqual(csv[1].slice(0, 9), ["2026-01-01", "2026-01-07", 6, 100, 121, 100, 110, result.observations[0].leftChange, result.observations[0].rightChange]);
  assert.equal(csv[1][9], "", "unavailable rolling estimates are blank in CSV");
  assert.deepEqual(csv[1].slice(10, 14), ["l-1", "l-7", "r-1", "r-7"]);
  assert.deepEqual(csv[1].slice(14, 18), ["2026-01-01T08:00:00Z", "2026-01-07T08:00:00Z", "2026-01-01T09:00:00Z", "2026-01-07T09:00:00Z"]);
  assert.deepEqual(csv[1].slice(18), ["2026-01-01T08:02:00Z", "2026-01-07T08:02:00Z", "2026-01-01T09:02:00Z", "2026-01-07T09:02:00Z"]);

  const manifest = researchCaseManifest("usd-tedpix", result, left, right, 12, "2026-01-08T00:00:00Z");
  assert.equal(manifest.case_id, "usd-tedpix");
  assert.equal(manifest.method_version, "1.0.1");
  assert.match(manifest.parameters.range_rule, /last day of the target month/);
  assert.equal(manifest.dataset_snapshot_at, "2026-01-08T00:00:00Z");
  assert.equal(manifest.dataset_snapshot_id, null);
  assert.equal(manifest.dataset_snapshot_url, null);
  assert.equal(researchCaseManifest("usd-tedpix", result, left, right, 12, null, "sha256:fixture").dataset_snapshot_id, "sha256:fixture");
  assert.equal(researchCaseManifest("usd-tedpix", result, left, right, 12, null, "sha256:fixture", "https://example.com/snapshot.json").dataset_snapshot_url, "https://example.com/snapshot.json");
  assert.equal(manifest.parameters.sample_n, result.observations.length);
  assert.equal(manifest.parameters.shared_level_n, result.commonLevels);
  assert.deepEqual(manifest.series.map((item) => item.observations.map((point) => point.date)), [
    ["2026-01-01", "2026-01-07"], ["2026-01-01", "2026-01-07"],
  ]);
  assert.equal(manifest.series[0].observations[0].source_record_id, "l-1");
  assert.equal(manifest.series[1].observations[1].source_published_at, "2026-01-07T09:00:00Z");
  assert.equal(JSON.parse(JSON.stringify(manifest)).parameters.rolling_correlation[0].value, null);
});

test("quarterly case excludes skipped quarters and keeps an explicit chart gap", () => {
  const liquidity = makeSeries("liquidity", [
    { date: "2025-06-21", value: 100 },
    { date: "2025-09-22", value: 110 },
    { date: "2026-03-20", value: 133.1 },
  ]);
  const cpi = makeSeries("cpi", [
    { date: "2025-06-21", value: 200 },
    { date: "2025-09-22", value: 220 },
    { date: "2026-03-20", value: 260 },
  ]);

  const result = quarterlyCpiCase(liquidity, cpi, null);

  assert.equal(result.commonLevels, 3);
  assert.equal(result.observations.length, 1);
  assert.equal(result.omittedInvalid, 1);
  assert.ok(Math.abs(result.observations[0].leftChange - 10) < 1e-12);
  assert.ok(Math.abs(result.observations[0].rightChange - 10) < 1e-12);
  assert.equal(result.leftChanges.length, 2);
  assert.equal(result.leftChanges[1].date, "2026-03-20");
  assert.equal(Number.isNaN(result.leftChanges[1].value), true);
  assert.equal(Number.isNaN(result.rightChanges[1].value), true);

  const csv = researchCaseCsvRows("liquidity-cpi", result, liquidity, cpi);
  assert.equal(csv.length, 2, "CSV includes only the valid quarter-to-quarter change");
  assert.equal(csv[1][0], "2025-06-21");
  assert.equal(csv[1][1], "2025-09-22");
  const manifest = researchCaseManifest("liquidity-cpi", result, liquidity, cpi, null, null);
  assert.equal(manifest.parameters.sample_n, 1);
  assert.equal(manifest.parameters.shared_level_n, 3);
  assert.equal(manifest.parameters.excluded_intervals, 1);
  assert.deepEqual(manifest.series.map((item) => item.observation_n), [3, 3]);
});

test("both research exports reproduce the pinned static data bundle", async () => {
  type ApiItem = {
    series: { id: string; title: string; description: string; group_id: Series["group"]; unit: string; frequency: Series["frequency"]; source_id: string };
    points: { date: string; value: number; source_record_id?: string | null; source_published_at?: string | null; retrieved_at?: string | null }[];
  };
  const bundle = JSON.parse(await readFile(new URL("../../public/data/api/v1/dashboard-data.json", import.meta.url), "utf8")) as { items: ApiItem[]; static_snapshot_at: string };
  const fromBundle = (id: string): Series => {
    const item = bundle.items.find((candidate) => candidate.series.id === id);
    assert.ok(item, `bundle contains ${id}`);
    return {
      id,
      title: item.series.title,
      shortTitle: item.series.title,
      group: item.series.group_id,
      unit: item.series.unit,
      frequency: item.series.frequency,
      source: item.series.source_id,
      description: item.series.description,
      color: "#000000",
      points: item.points.map((point) => ({ date: point.date, value: point.value, sourceRecordId: point.source_record_id, sourcePublishedAt: point.source_published_at, retrievedAt: point.retrieved_at })),
    };
  };

  assert.equal(bundle.static_snapshot_at, "2026-12-05T13:19:54Z");
  for (const scenario of [
    { id: "usd-tedpix" as const, left: fromBundle("usd-free"), right: fromBundle("tedpix"), months: 12 as const, expectedSamples: 241, expectedLevels: 242, expectedStart: "2025-12-01", expectedEnd: "2026-12-01" },
    { id: "liquidity-cpi" as const, left: fromBundle("liquidity"), right: fromBundle("cpi-ir-cbi"), months: null, expectedSamples: 19, expectedLevels: 20, expectedStart: "2021-06-21", expectedEnd: "2026-03-20" },
  ]) {
    const result = scenario.id === "usd-tedpix"
      ? sharedSessionCase(scenario.left, scenario.right, scenario.months)
      : quarterlyCpiCase(scenario.left, scenario.right, scenario.months);
    const csv = researchCaseCsvRows(scenario.id, result, scenario.left, scenario.right);
    const manifest = researchCaseManifest(scenario.id, result, scenario.left, scenario.right, scenario.months, bundle.static_snapshot_at);

    assert.equal(result.observations.length, scenario.expectedSamples);
    assert.equal(result.commonLevels, scenario.expectedLevels);
    assert.equal(result.firstDate, scenario.expectedStart);
    assert.equal(result.lastDate, scenario.expectedEnd);
    assert.equal(csv.length - 1, result.observations.length);
    assert.equal(manifest.dataset_snapshot_at, bundle.static_snapshot_at);
    assert.equal(manifest.parameters.sample_n, result.observations.length);
    assert.equal(manifest.parameters.shared_level_n, result.commonLevels);
    assert.deepEqual(manifest.series.map((item) => item.observation_n), [result.commonLevels, result.commonLevels]);
    assert.deepEqual(manifest.series.map((item) => item.observations.map((point) => [point.date, point.value])), [
      result.leftLevels.map((point) => [point.date, point.value]),
      result.rightLevels.map((point) => [point.date, point.value]),
    ]);
    if (scenario.id === "usd-tedpix") {
      const exported = JSON.parse(JSON.stringify(manifest));
      const advanced = exported.advanced_analysis;
      assert.ok(advanced);
      assert.ok(advanced.regime_input_history[0].date < scenario.expectedStart);
      assert.ok(advanced.regime_input_history.some((point: { date: string }) => !result.leftLevels.some((level) => level.date === point.date)));
      const reproduced = dailyCaseDiagnostics(result, advanced.regime_input_history);
      assert.deepEqual(JSON.parse(JSON.stringify(reproduced.lag)), advanced.lag_correlations);
      assert.deepEqual(JSON.parse(JSON.stringify(reproduced.halves)), advanced.subperiod_correlations);
      assert.deepEqual(JSON.parse(JSON.stringify(reproduced.regimes)), advanced.regime_correlations);
    } else {
      assert.equal(manifest.advanced_analysis, null);
    }
    assert.deepEqual(csv.slice(1).map((row) => row.slice(0, 9)), result.observations.map((row) => [
      row.previousDate, row.date, row.intervalDays, row.leftPreviousLevel, row.leftLevel,
      row.rightPreviousLevel, row.rightLevel, row.leftChange, row.rightChange,
    ]));
    const sourceStart = scenario.id === "usd-tedpix" ? 10 : 9;
    const byDate = (item: Series) => new Map(item.points.map((point) => [point.date, point.sourceRecordId ?? ""]));
    const leftRecords = byDate(scenario.left);
    const rightRecords = byDate(scenario.right);
    assert.deepEqual(csv.slice(1).map((row) => row.slice(sourceStart, sourceStart + 4)), result.observations.map((row) => [
      leftRecords.get(row.previousDate) ?? "", leftRecords.get(row.date) ?? "",
      rightRecords.get(row.previousDate) ?? "", rightRecords.get(row.date) ?? "",
    ]));
  }
});

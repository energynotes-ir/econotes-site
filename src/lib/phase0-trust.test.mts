import assert from "node:assert/strict";
import test from "node:test";
import type { Series } from "./data.ts";
import { missingPilotSeries, pilotSeriesIds, seriesFreshness } from "./phase0-trust.ts";

const item: Series = {
  id: "usd-free", title: "USDT", shortTitle: "USDT", group: "currency", unit: "تومان",
  frequency: "daily", source: "Wallex", description: "", color: "",
  points: [{ date: "2026-12-01", value: 296603 }],
  lastCheckedAt: "2026-12-16T10:00:00Z",
};
const today = "2026-12-16";
const now = Date.parse(today + "T12:00:00Z");

test("checking an older series again does not make its observations fresh", () => {
  assert.equal(seriesFreshness(item, "2026-12-08", Date.parse("2026-12-08")), null);
  assert.equal(seriesFreshness(item, today, now), "stale");
});

test("delay requires a verified absence after a deadline and clears when the period arrives", () => {
  const nextRelease = { period: "2026-12-15", scheduledAt: "2026-12-15T18:00:00Z", verifiedAt: "2026-12-15T12:00:00Z" };
  assert.equal(seriesFreshness({ ...item, nextRelease }, today, now), "stale");
  const verified = { ...item, nextRelease: { ...nextRelease, verifiedAt: "2026-12-16T10:00:00Z" } };
  assert.equal(seriesFreshness(verified, today, now), "delayed");
  assert.equal(seriesFreshness({ ...verified, points: [{ date: "2026-12-15", value: 300000 }] }, today, now), null);
});

test("a successful partial catalog lists the actual missing pilot ID", () => {
  assert.deepEqual(missingPilotSeries(pilotSeriesIds.filter((id) => id !== "cpi-ir-cbi").map((id) => ({ id }))), ["cpi-ir-cbi"]);
});

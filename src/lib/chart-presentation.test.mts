import assert from "node:assert/strict";
import test from "node:test";
import { chartObservationMode, shouldShowObservationMarkers } from "./chart-presentation.ts";

test("step interpolation is limited to low-frequency point-in-time levels", () => {
  assert.equal(chartObservationMode({ id: "liquidity", group: "money", unit: "هزار میلیارد ریال", frequency: "quarterly" }), "held-level");
  assert.equal(chartObservationMode({ id: "cpi-ir-cbi", group: "prices", unit: "شاخص · پایه ۱۴۰۰=۱۰۰", frequency: "monthly" }), "held-level");

  assert.equal(chartObservationMode({ id: "cpi-mom-cbi", group: "prices", unit: "درصد ماهانه", frequency: "monthly" }), "period-observation");
  assert.equal(chartObservationMode({ id: "cpi-yoy-cbi", group: "prices", unit: "درصد نقطه‌به‌نقطه", frequency: "monthly" }), "period-observation");
  assert.equal(chartObservationMode({ id: "omo-repo", group: "money", unit: "همت", frequency: "weekly" }), "period-flow");
  assert.equal(chartObservationMode({ id: "usd-real", group: "currency", unit: "شاخص؛ ماه اول=۱۰۰", frequency: "monthly" }), "period-observation");
  assert.equal(chartObservationMode({ id: "new-series", group: "prices", unit: "درصد", frequency: "monthly" }), "period-observation");
});

test("observation markers appear for readable non-daily windows", () => {
  assert.equal(shouldShowObservationMarkers("monthly", 36), true);
  assert.equal(shouldShowObservationMarkers("weekly", 60), true);
  assert.equal(shouldShowObservationMarkers("weekly", 61), false);
  assert.equal(shouldShowObservationMarkers("daily", 30), false);
});

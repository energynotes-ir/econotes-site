import { strict as assert } from "node:assert";
import { test } from "node:test";
import { bondQuality } from "./bond-quality.ts";

test("bond chart eligibility uses the recorded snapshot, price and trade date", () => {
  const bond = { price: 100, ytm: 30, last_traded_date: "2026-12-01", maturity_date: "2027-01-01" };
  assert.equal(bondQuality(bond, "2026-12-05T13:19:54Z"), "current");
  assert.equal(bondQuality({ ...bond, last_traded_date: "2026-11-01" }, "2026-12-05T13:19:54Z"), "stale");
  assert.equal(bondQuality({ ...bond, price: 0 }, "2026-12-05T13:19:54Z"), "invalid");
  assert.equal(bondQuality({ ...bond, maturity_date: "2026-12-05" }, "2026-12-05T13:19:54Z"), "stale");
  assert.equal(bondQuality({ ...bond, last_traded_date: "2026-12-06" }, "2026-12-05T13:19:54Z"), "unknown");
  assert.equal(bondQuality(bond, null), "unknown");
  assert.equal(bondQuality({ ...bond, last_traded_date: "2026-12-05" }, "2026-12-04T21:00:00Z"), "current");
});

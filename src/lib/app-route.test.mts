import assert from "node:assert/strict";
import test from "node:test";
import { appHash, parseAppHash } from "./app-route.ts";

test("research case links preserve the difference between the default range and all history", () => {
  assert.equal(parseAppHash("#/analysis/case/usd-tedpix").range, 12);
  assert.equal(parseAppHash("#/analysis/case/usd-tedpix?range=all").range, null);
  assert.equal(appHash({ view: "analysis", caseId: "usd-tedpix", range: null }), "#/analysis/case/usd-tedpix?range=all");
});

test("market subpages have stable direct links for every market and risk view", () => {
  for (const marketSubview of ["currency", "indices", "gold", "bonds", "risk"] as const) {
    const route = { view: "markets" as const, marketSubview };
    assert.deepEqual(parseAppHash(appHash(route)), route);
  }
});

test("unknown market subpages fall back to the default indices view", () => {
  assert.deepEqual(parseAppHash("#/markets/unknown"), { view: "markets", marketSubview: "indices" });
});

test("the previous risk-tool link opens the risk market page", () => {
  const route = parseAppHash("#/analysis/tools/risk");
  assert.deepEqual(route, { view: "markets", marketSubview: "risk" });
  assert.equal(appHash(route), "#/markets/risk");
});

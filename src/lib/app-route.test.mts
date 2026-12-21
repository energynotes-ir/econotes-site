import assert from "node:assert/strict";
import test from "node:test";
import { appHash, parseAppHash } from "./app-route.ts";
import { snapshotArchiveUrl } from "./api.ts";

test("snapshot archive links use the configured static data root", () => {
  const id = `sha256:${"a".repeat(64)}`;
  assert.equal(snapshotArchiveUrl(id, "/data/api/v1"), `/data/snapshots/${"a".repeat(64)}.json`);
  assert.equal(snapshotArchiveUrl(id, "https://example.com/public/data/api/v1/"), `https://example.com/public/data/snapshots/${"a".repeat(64)}.json`);
  assert.equal(snapshotArchiveUrl(null, "/data/api/v1"), null);
  assert.equal(snapshotArchiveUrl("sha256:../other", "/data/api/v1"), null);
  assert.equal(snapshotArchiveUrl(id, "/data/api/v2"), null);
});

test("research case links preserve the difference between the default range and all history", () => {
  assert.equal(parseAppHash("#/analysis/case/usd-tedpix").range, 12);
  assert.equal(parseAppHash("#/analysis/case/usd-tedpix?range=1").range, 1);
  assert.equal(parseAppHash("#/analysis/case/usd-tedpix?range=all").range, null);
  assert.equal(appHash({ view: "analysis", caseId: "usd-tedpix", range: null }), "#/analysis/case/usd-tedpix?range=all");
});

test("series links preserve a custom date window", () => {
  const route = parseAppHash("#/series/usd-free?range=12&from=2025-01-01&to=2025-03-31");
  assert.deepEqual(route, { view: "series", seriesId: "usd-free", range: 12, from: "2025-01-01", to: "2025-03-31" });
  assert.equal(appHash(route), "#/series/usd-free?range=12&from=2025-01-01&to=2025-03-31");
});

test("catalog links preserve the selected annual macro series", () => {
  const route = parseAppHash("#/catalog?macro=SL_UEM_TOTL_ZS");
  assert.deepEqual(route, { view: "catalog", macroId: "SL_UEM_TOTL_ZS" });
  assert.equal(appHash(route), "#/catalog?macro=SL_UEM_TOTL_ZS");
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

test("analysis tool links preserve workspace context and relationship transforms", () => {
  const route = parseAppHash("#/analysis/tools/relationships?months=3&window=120&display=native&left=tedpix&right=usd-free&leftTransform=difference&rightTransform=log-growth&regime=usd-free&mode=persistent&periods=9&shock=-4");
  assert.deepEqual(route, {
    view: "analysis",
    analysisTool: "relationships",
    analysisContext: {
      months: 3,
      windowSize: 120,
      displayMode: "native",
      leftId: "tedpix",
      rightId: "usd-free",
      leftTransform: "difference",
      rightTransform: "log-growth",
      regimeDriverId: "usd-free",
      scenarioMode: "persistent",
      scenarioPeriods: 9,
      shock: -4,
    },
  });
  assert.equal(appHash(route), "#/analysis/tools/relationships?months=3&window=120&display=native&left=tedpix&right=usd-free&leftTransform=difference&rightTransform=log-growth&regime=usd-free&mode=persistent&periods=9&shock=-4");
});

test("analysis links distinguish all history and omitted shock from zero", () => {
  assert.deepEqual(parseAppHash("#/analysis/tools/relationships?months=all"), {
    view: "analysis", analysisTool: "relationships", analysisContext: { months: null },
  });
  assert.deepEqual(parseAppHash("#/analysis/tools/scenario?shock=0"), {
    view: "analysis", analysisTool: "scenario", analysisContext: { shock: 0 },
  });
  assert.deepEqual(parseAppHash("#/analysis/tools/scenario?shock="), {
    view: "analysis", analysisTool: "scenario",
  });
});

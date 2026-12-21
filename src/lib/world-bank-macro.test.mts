import test from "node:test";
import assert from "node:assert/strict";
import { normalizedWorldBankComparison, worldBankPrecision, worldBankSeriesEvidence, worldBankSeriesKind } from "./world-bank-macro.ts";

test("World Bank evidence reports continuous annual coverage", () => {
  const evidence = worldBankSeriesEvidence({
    group: "growth",
    points: [{ year: "2021", value: 1 }, { year: "2022", value: 2 }, { year: "2023", value: 3 }],
  });
  assert.deepEqual(evidence, {
    firstYear: "2021",
    lastYear: "2023",
    observations: 3,
    missingYears: [],
    coverageLabel: "پوشش پیوسته",
  });
});

test("World Bank evidence exposes missing years instead of hiding gaps", () => {
  const evidence = worldBankSeriesEvidence({
    group: "trade",
    points: [{ year: "2021", value: 1 }, { year: "2023", value: 3 }],
  });
  assert.equal(evidence.coverageLabel, "فاصلهٔ سالانه دارد");
  assert.deepEqual(evidence.missingYears, ["2022"]);
});

test("labor series keeps its modeled ILO label", () => {
  assert.equal(worldBankSeriesKind("labor"), "برآورد مدل‌شدهٔ ILO");
  assert.equal(worldBankSeriesKind("growth"), "حساب‌های ملی WDI");
  assert.equal(worldBankSeriesKind("income"), "شاخص درآمد و قدرت خرید WDI");
  assert.equal(worldBankSeriesKind("demography"), "برآورد جمعیتی WDI");
  assert.equal(worldBankSeriesKind("prices"), "شاخص قیمت کلان WDI");
  assert.equal(worldBankSeriesKind("trade"), "حساب‌های ملی تجارت WDI");
});

test("annual macro precision follows the displayed unit", () => {
  assert.equal(worldBankPrecision({ group: "demography", unit: "نفر" }), 0);
  assert.equal(worldBankPrecision({ group: "income", unit: "دلار بین‌المللی جاری به ازای نفر" }), 0);
  assert.equal(worldBankPrecision({ group: "prices", unit: "درصد" }), 2);
});

test("normalized annual comparison aligns common years and anchors both series at 100", () => {
  const result = normalizedWorldBankComparison(
    [{ year: "2019", value: 50 }, { year: "2020", value: 75 }, { year: "2021", value: 100 }],
    [{ year: "2018", value: 80 }, { year: "2019", value: 40 }, { year: "2021", value: 60 }],
  );
  assert.deepEqual(result?.years, ["2019", "2021"]);
  assert.deepEqual(result?.left.map((point) => point.value), [100, 200]);
  assert.deepEqual(result?.right.map((point) => point.value), [100, 150]);
});

test("normalized annual comparison refuses a zero or sparse base", () => {
  assert.equal(normalizedWorldBankComparison([{ year: "2020", value: 0 }, { year: "2021", value: 1 }], [{ year: "2020", value: 2 }, { year: "2021", value: 3 }]), null);
  assert.equal(normalizedWorldBankComparison([{ year: "2020", value: 1 }], [{ year: "2020", value: 2 }]), null);
});

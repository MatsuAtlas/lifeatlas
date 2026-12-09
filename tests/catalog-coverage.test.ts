import assert from "node:assert/strict";
import test from "node:test";

import { cities, cityOrder } from "../data/cities.ts";
import { officialSalaryBenchmarkSource, taxCalculationStatus } from "../lib/calculations/legacy-engine.ts";

import { assessCatalogFreshness, buildCatalogCoverage } from "../lib/data/catalog-coverage.ts";

test("reports deterministic coverage for all 71 cities without inflating unsupported calculations", () => {
  const coverage = buildCatalogCoverage(new Date("2026-08-31T00:00:00Z"));
  assert.equal(coverage.summary.cityCount, 71);
  assert.equal(coverage.summary.calculationAvailable, 71);
  assert.equal(coverage.summary.calculationUnavailable, 0);
  assert.equal(coverage.summary.highConfidence + coverage.summary.mediumConfidence + coverage.summary.lowConfidence, 71);
  assert.equal(coverage.summary.containsSavedEstimate, 57);
  assert.equal(coverage.rows.filter((row) => row.calculationStatus === "unavailable").every((row) => row.confidenceLevel === "low"), true);
});

test("separates current, review-due, stale and unknown catalog dates", () => {
  const now = new Date("2026-08-31T00:00:00Z");
  assert.equal(assessCatalogFreshness("2026年8月24日", now).status, "current");
  assert.equal(assessCatalogFreshness("2026-01-01", now).status, "review");
  assert.equal(assessCatalogFreshness("2025-01-01", now).status, "stale");
  assert.equal(assessCatalogFreshness("unknown", now).status, "unknown");
});

test("calculable cities never cite an unsupported tax source, and saved-estimate salaries are not official benchmarks", () => {
  for (const cityId of cityOrder) {
    const city = cities[cityId];
    if (taxCalculationStatus(city) === "unavailable") continue;
    assert.equal(city.dataSources.some((item) => /未対応/.test(`${item.period}${item.source}`)), false, `${cityId} cites an unsupported tax source`);
  }
  for (const cityId of ["sapporo", "fukuoka", "sydney", "brisbane", "perth", "dallas", "sanFrancisco", "miami", "seattle", "yokohama", "nagoya", "kyoto", "ottawa", "edmonton", "austin", "houston", "sanJose", "sanDiego", "manchester", "munich", "frankfurt", "hamburg", "lyon", "adelaide", "canberra", "abuDhabi", "riyadh", "bangalore", "edinburgh", "milan", "lisbon", "madrid", "bogota", "buenosAires", "santiago"] as const) {
    assert.equal(officialSalaryBenchmarkSource(cities[cityId]), null, `${cityId} must not expose an official salary benchmark`);
  }
});

test("Canadian city rents use CMHC's October 2026 one-bedroom turnover-unit averages", () => {
  const expected = { vancouver: 2_075, toronto: 1_956, montreal: 1_358, calgary: 1_534, ottawa: 1_738, edmonton: 1_285 } as const;
  for (const [cityId, rent] of Object.entries(expected) as Array<[keyof typeof expected, number]>) {
    assert.equal(cities[cityId].costs.rent, rent, cityId);
    assert.ok(cities[cityId].dataSources.some((item) => item.source.startsWith("Canada Mortgage and Housing Corporation") && item.item.startsWith("家賃")), cityId);
  }
});

test("US city rents use HUD's FY2027 one-bedroom Fair Market Rents", () => {
  const expected = { newYork: 2_729, losAngeles: 2_402, sanFrancisco: 3_003, sanJose: 2_778, sanDiego: 2_335, seattle: 2_180, chicago: 1_780, boston: 2_518, washingtonDc: 2_204, dallas: 1_536, houston: 1_261, austin: 1_530, miami: 2_121 } as const;
  for (const [cityId, rent] of Object.entries(expected) as Array<[keyof typeof expected, number]>) {
    assert.equal(cities[cityId].costs.rent, rent, cityId);
    assert.ok(cities[cityId].dataSources.some((item) => item.source.startsWith("U.S. Department of Housing and Urban Development") && item.item.startsWith("家賃")), cityId);
  }
});

test("UK city rents use ONS Price Index of Private Rents one-bedroom averages for October 2026", () => {
  const expected = { london: 1_774, manchester: 1_010, edinburgh: 1_038 } as const;
  for (const [cityId, rent] of Object.entries(expected) as Array<[keyof typeof expected, number]>) {
    assert.equal(cities[cityId].costs.rent, rent, cityId);
    assert.ok(cities[cityId].dataSources.some((item) => item.source.startsWith("Office for National Statistics・Price Index of Private Rents") && item.item.startsWith("家賃")), cityId);
  }
});

test("Dublin rent uses the RTB one-bedroom new-tenancy average for Q4 2025", () => {
  assert.equal(cities.dublin.costs.rent, 1_741);
  assert.ok(cities.dublin.dataSources.some((item) => item.source.startsWith("Residential Tenancies Board") && item.item.startsWith("家賃")));
});

test("Sydney, Brisbane and Adelaide rents use the latest state bond-lodgement medians for one-bedroom flats", () => {
  const expected = { sydney: [3_033, "NSW Department of Communities and Justice"], brisbane: [2_557, "Residential Tenancies Authority (Queensland)"], adelaide: [2_054, "Consumer and Business Services (South Australia)"] } as const;
  for (const [cityId, [rent, agency]] of Object.entries(expected) as Array<[keyof typeof expected, readonly [number, string]]>) {
    assert.equal(cities[cityId].costs.rent, rent, cityId);
    assert.ok(cities[cityId].dataSources.some((item) => item.source.startsWith(agency) && item.item.startsWith("家賃")), cityId);
  }
  // 週額中央値（シドニー$700・アデレード$474は2026年4〜6月期、ブリスベン$590は7〜9月期）×52÷12 を四捨五入した月額。
  assert.deepEqual([700, 590, 474].map((weekly) => Math.round((weekly * 52) / 12)), [3_033, 2_557, 2_054]);
});

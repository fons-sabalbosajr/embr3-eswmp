/**
 * An admin unit change reaches the portal's baseline.
 *
 * The defect this pins (live data, 2026-12): Maria Aurora's ECC was amended and
 * the admin moved the SLF from tons to m³. The facility record changed, but the
 * stored baseline kept `baselineUnit: "tons"` (Total Volume Accepted 2,121.35
 * tons), and the portal — which prefers the baseline's unit — kept showing tons.
 * A reverted submission even paired the converted figure (4,242.7) with the old
 * "tons" label.
 *
 * Pure checks plus source assertions on the routes. Run: npm test (from server/)
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { normalizeBaselineScalarUnits } = require("../utils/baselineCellEntries");

const MARIA_AURORA_M3 = {
  numberOfCell: 2,
  cellCapacities: [33600, 21060],
  cellCapacityUnits: ["m³", "m³"],
  volumeCapacityUnit: "m³",
  wasteReceivedUnit: "m³",
};

const STORED_TONS_BASELINE = {
  baselineUnit: "tons",
  totalVolumeAccepted: 2121.35,
  totalVolumeAcceptedUnit: "tons",
  activeCellResidualVolume: 2121.35,
  activeCellResidualUnit: "tons",
  activeCellInertVolume: null,
  activeCellInertUnit: "tons",
};

test("a tons baseline is CONVERTED into the facility's new m³ unit, not relabelled", () => {
  const out = normalizeBaselineScalarUnits(STORED_TONS_BASELINE, MARIA_AURORA_M3);
  assert.equal(out.baselineUnit, "m³");
  assert.equal(out.totalVolumeAccepted, 4242.7);
  assert.equal(out.totalVolumeAcceptedUnit, "m³");
  assert.equal(out.activeCellResidualVolume, 4242.7);
  // An empty figure only follows the label.
  assert.equal(out.activeCellInertVolume, null);
  assert.equal(out.activeCellInertUnit, "m³");
  // Pure: the stored record is not mutated.
  assert.equal(STORED_TONS_BASELINE.totalVolumeAccepted, 2121.35);
});

test("a baseline already in the declared unit is unchanged", () => {
  const out = normalizeBaselineScalarUnits(
    { baselineUnit: "m³", totalVolumeAccepted: 4242.7, totalVolumeAcceptedUnit: "m³" },
    MARIA_AURORA_M3,
  );
  assert.equal(out.totalVolumeAccepted, 4242.7);
  assert.equal(out.totalVolumeAcceptedUnit, "m³");
});

test("a figure with no unit field falls back to the record's baselineUnit", () => {
  const out = normalizeBaselineScalarUnits(
    { baselineUnit: "tons", totalVolumeAccepted: 100 },
    MARIA_AURORA_M3,
  );
  assert.equal(out.totalVolumeAccepted, 200);
  assert.equal(out.baselineUnit, "m³");
});

test("never guesses: unknown units and undeclared facilities are left alone", () => {
  const unknown = { totalVolumeAccepted: 50, totalVolumeAcceptedUnit: "", baselineUnit: "" };
  const out = normalizeBaselineScalarUnits(unknown, MARIA_AURORA_M3);
  assert.equal(out.totalVolumeAccepted, 50);
  assert.equal(out.baselineUnit, "", "baselineUnit is that figure's fallback label, so it stays");

  const undeclared = normalizeBaselineScalarUnits(STORED_TONS_BASELINE, { numberOfCell: 1 });
  assert.equal(undeclared, STORED_TONS_BASELINE);
});

test("a partial save payload stays partial — absent fields gain no unit", () => {
  // The save path drops an absent Total Volume Accepted to PRESERVE the stored
  // one; stamping a unit on it would relabel that stored figure.
  const out = normalizeBaselineScalarUnits(
    { baselineUnit: "tons", totalVolumeAccepted: undefined, totalVolumeAcceptedUnit: undefined },
    MARIA_AURORA_M3,
  );
  assert.equal(out.totalVolumeAcceptedUnit, undefined);
});

const dataSlfRoute = fs.readFileSync(path.join(__dirname, "../routes/dataSLF.js"), "utf8");
const facilityRoute = fs.readFileSync(path.join(__dirname, "../routes/slfFacilities.js"), "utf8");

test("the portal and admin baseline reads return figures in the facility's unit", () => {
  assert.match(dataSlfRoute, /res\.json\(normalizeBaselineScalarUnits\(\{\s*baselineUnit,/);
  assert.match(dataSlfRoute, /Object\.assign\(row, normalizeBaselineScalarUnits\(row, facility\)\)/);
});

test("the portal baseline save stores the figures in the facility's unit", () => {
  assert.match(dataSlfRoute, /Object\.assign\(fieldMap, normalizeBaselineScalarUnits\(fieldMap, saveFacility\)\)/);
});

test("a preserved Total Volume Accepted keeps the unit it was stored in", () => {
  assert.match(
    dataSlfRoute,
    /delete updateFields\.totalVolumeAccepted;[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*delete updateFields\.totalVolumeAcceptedUnit;/,
  );
});

test("a portal submission never re-declares the facility's unit", () => {
  // syncFacilityDeclaredUnit is only for the ADMIN baseline edit now.
  const calls = dataSlfRoute.match(/await syncFacilityDeclaredUnit\(/g) || [];
  assert.equal(calls.length, 1);
  assert.match(dataSlfRoute, /router\.put\("\/baselines\/:id"[\s\S]*?await syncFacilityDeclaredUnit\(/);
});

test("an admin unit change converts the facility's stored baseline containers", () => {
  assert.match(facilityRoute, /if \(unitIsChanging\) \{\s*await convertBaselineContainersToFacilityUnit\(req, record\);/);
  // Containers only — submissions keep their own per-truck units.
  assert.match(facilityRoute, /\$or: \[\{ trucks: \{ \$exists: false \} \}, \{ trucks: \{ \$size: 0 \} \}\]/);
});

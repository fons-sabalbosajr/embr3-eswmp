/**
 * Edit & Resubmit — every unit on a REVERTED entry's transport entries (waste
 * volumes and truck capacities) is editable, and each change CONVERTS the figure
 * (resubmitUnit.js). Old entries can predate the facility's current unit
 * (tons → m³ after an ECC amendment); this is how they get updated.
 *
 * Run: npm test  (from front-end/)
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  capacityToUnit,
  entriesUnit,
  rollupVehicleVolume,
  rowToUnit,
  stampEntryUnits,
  trucksToUnit,
  vehicleUnitChange,
} from "../resubmitUnit.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(here, "..", ...p), "utf8");

test("10 tons becomes 20 m³, and the filed figure is kept", () => {
  const { row, changed } = rowToUnit({ actualVolume: 10, actualVolumeUnit: "tons" }, "m³");
  assert.equal(changed, true);
  assert.equal(row.actualVolume, 20);
  assert.equal(row.actualVolumeUnit, "m³");
  assert.equal(row.enteredVolume, 10);
  assert.equal(row.enteredVolumeUnit, "tons");
});

test("converting back lands exactly on the filed figure", () => {
  const there = rowToUnit({ actualVolume: 3.333, actualVolumeUnit: "tons" }, "m³").row;
  const back = rowToUnit(there, "tons").row;
  assert.equal(back.actualVolume, 3.333);
  assert.equal(back.actualVolumeUnit, "tons");
  assert.equal("enteredVolume" in back, false);
  assert.equal("enteredVolumeUnit" in back, false);
});

test("a unit change is never a relabel — the figure always moves", () => {
  const { row } = rowToUnit({ actualVolume: 20, actualVolumeUnit: "m³" }, "tons");
  assert.equal(row.actualVolume, 10);
  assert.equal(capacityToUnit({ capacity: 8, capacityUnit: "tons" }, "m³").row.capacity, 16);
});

test("an unlabelled row uses the fallback unit; an unknown unit is never guessed", () => {
  assert.equal(rowToUnit({ actualVolume: 5 }, "m³", "tons").row.actualVolume, 10);
  const unknown = rowToUnit({ actualVolume: 5, actualVolumeUnit: "kg" }, "m³");
  assert.equal(unknown.skipped, true);
  assert.equal(unknown.row.actualVolume, 5);
  assert.equal(unknown.row.actualVolumeUnit, "kg");
  assert.equal(capacityToUnit({ capacity: 5, capacityUnit: "kg" }, "m³").skipped, true);
});

test("an empty figure just takes the new unit", () => {
  const { row, changed } = vehicleUnitChange({ actualVolume: null, actualVolumeUnit: "m³" }, "actualVolumeUnit", "tons");
  assert.equal(changed, false);
  assert.equal(row.actualVolumeUnit, "tons");
  assert.equal(vehicleUnitChange({ capacity: null, capacityUnit: "m³" }, "capacityUnit", "tons").row.capacityUnit, "tons");
});

test("the entry editor converts one vehicle's volume or capacity at a time", () => {
  const vehicle = { actualVolume: 4, actualVolumeUnit: "tons", capacity: 6, capacityUnit: "m³" };
  const volume = vehicleUnitChange(vehicle, "actualVolumeUnit", "m³").row;
  assert.equal(volume.actualVolume, 8);
  assert.equal(volume.capacity, 6, "capacity untouched by a volume change");
  const capacity = vehicleUnitChange(vehicle, "capacityUnit", "tons").row;
  assert.equal(capacity.capacity, 3);
  assert.equal(capacity.actualVolume, 4, "volume untouched by a capacity change");
});

test("all units of every entry convert — volumes AND capacities", () => {
  const { trucks, changed } = trucksToUnit(
    [
      {
        actualVolume: 6,
        actualVolumeUnit: "tons",
        truckCapacity: 6,
        truckCapacityUnit: "tons",
        vehicles: [
          { actualVolume: 2, actualVolumeUnit: "tons", capacity: 3, capacityUnit: "tons" },
          { actualVolume: 4, actualVolumeUnit: "tons", capacity: 3, capacityUnit: "tons" },
        ],
      },
    ],
    "m³",
    "tons",
  );
  assert.equal(changed, 5, "two volumes, two vehicle capacities, one truck capacity");
  const [t] = trucks;
  assert.equal(t.actualVolume, 12, "the total is re-derived from the converted vehicles");
  assert.equal(t.actualVolumeUnit, "m³");
  assert.equal(t.truckCapacity, 12);
  assert.equal(t.truckCapacityUnit, "m³");
  assert.deepEqual(t.vehicles.map((v) => [v.actualVolume, v.actualVolumeUnit]), [[4, "m³"], [8, "m³"]]);
  assert.deepEqual(t.vehicles.map((v) => [v.capacity, v.capacityUnit]), [[6, "m³"], [6, "m³"]]);
});

test("a mixed-unit entry totals in ONE unit, never tons + m³ as plain numbers", () => {
  const { total, unit } = rollupVehicleVolume(
    [
      { actualVolume: 10, actualVolumeUnit: "m³" },
      { actualVolume: 5, actualVolumeUnit: "tons" },
    ],
    "m³",
  );
  assert.equal(unit, "m³");
  assert.equal(total, 20);
});

test("entriesUnit names one unit, or none when mixed", () => {
  assert.equal(entriesUnit([{ actualVolumeUnit: "tons" }, { actualVolumeUnit: "ton" }], "m³"), "tons");
  assert.equal(entriesUnit([{ actualVolumeUnit: "tons" }, { actualVolumeUnit: "m3" }], "m³"), "");
  assert.equal(entriesUnit([{}], "m³"), "m³");
  assert.equal(entriesUnit([], "m³"), "");
});

test("a loaded record's unlabelled rows keep the unit they were filed in", () => {
  const [truck] = stampEntryUnits(
    [{ actualVolume: 5, vehicles: [{ actualVolume: 5 }] }],
    "tons",
  );
  assert.equal(truck.actualVolumeUnit, "tons");
  assert.equal(truck.truckCapacityUnit, "tons");
  assert.equal(truck.vehicles[0].actualVolumeUnit, "tons");
  assert.equal(truck.vehicles[0].capacityUnit, "tons");
});

test("units are editable ONLY while correcting a reverted entry", () => {
  const tab = read("DataEntryTab.jsx");
  assert.match(
    tab,
    /const canChangeResubmitUnit = Boolean\(editingRevertedId && changeResubmitUnit && trucks\.length\);/,
  );
  const hook = read("hooks", "useEditSubmission.js");
  assert.match(hook, /if \(!editingRevertedId \|\| !to \|\| !trucks\.length\) return;/);
  const modals = read("SLFPortalModals.jsx");
  assert.match(modals, /const unitsEditable = Boolean\(editingRevertedId\);/);
  assert.equal(
    (modals.match(/disabled=\{!unitsEditable\}/g) || []).length,
    2,
    "both the capacity and the waste-volume unit in the entry editor",
  );
});

test("saving a transport entry keeps a reverted entry's own units", () => {
  // Forcing the baseline unit on save would RELABEL an old tons figure as m³.
  const editors = read("hooks", "useRecordEditors.js");
  assert.match(editors, /const keepOwnUnits = Boolean\(late\?\.editingRevertedId\);/);
  assert.match(editors, /actualVolumeUnit: keepOwnUnits \? rest\.actualVolumeUnit \|\| entryUnit : entryUnit,/);
  assert.match(read("index.jsx"), /late\.editingRevertedId = editingRevertedId;/);
});

test("the +10% declared-capacity check compares in the entered unit", () => {
  assert.match(
    read("hooks", "useFleetEditors.js"),
    /getDeclaredVehicleCapacity\(truckDraft\.hauler, v\.plateNumber, v\.capacityUnit\)/,
  );
});

test("Edit & Resubmit keeps the baseline in the SLF's declared unit", () => {
  const hook = read("hooks", "useEditSubmission.js");
  assert.match(hook, /const declaredUnit = slfUnit \|\| recordBaselineUnit;\s*setBaselineUnit\(declaredUnit\);/);
  assert.doesNotMatch(hook, /setBaselineUnit\(recordBaselineUnit\)/);
  assert.match(hook, /stampEntryUnits\(record\.trucks \|\| \[\], recordBaselineUnit\)/);
});

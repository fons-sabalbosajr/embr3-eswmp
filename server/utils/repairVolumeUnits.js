/**
 * Repair volume units stored outside the schema enum ("tons", "m³", "m3").
 *
 * PWS, 2026-12-11: a resubmission failed with "capacityUnit: `TONS` is not a
 * valid enum value". Two routes wrote units with $set, which skips schema
 * validation: the manual cell organizer and the bulk (file) organizer. They
 * stored the unit as typed or as it came from Excel, so "TONS" could sit in a
 * submission or a baseline roster. Any later full save of that document (a
 * resubmit, an admin edit, an approval) is then refused by Mongoose.
 *
 * The writers now store only enum values (routes/dataSLF.js). This step fixes
 * what is already stored, with the same mapping as normalizeVolumeUnit:
 *   - a unit containing "ton" (TONS, Tons, tonnes) becomes "tons";
 *   - any other unknown text (M3, cu.m) becomes "m³";
 *   - an empty string is removed, so the field's schema default applies.
 *
 * Idempotent: each update matches only invalid values, so a second run changes
 * nothing. Runs on the native collection, so it changes neither updatedAt nor
 * the visibility of a record.
 */
const DataSLF = require("../models/DataSLF");
const { writeLog } = require("./logger");

const VALID = ["tons", "m³", "m3"];
const TON = /ton/i;

// [array path for the doc filter, field, update path with $[e] as the element]
// Nested paths go through $[o] limited to elements that HAVE a vehicles array:
// $[] fails the whole update when one hauler or truck has none.
const TARGETS = [
  ["trucks", "truckCapacityUnit", "trucks.$[e].truckCapacityUnit"],
  ["trucks", "actualVolumeUnit", "trucks.$[e].actualVolumeUnit"],
  ["trucks", "enteredVolumeUnit", "trucks.$[e].enteredVolumeUnit"],
  ["trucks.vehicles", "capacityUnit", "trucks.$[o].vehicles.$[e].capacityUnit"],
  ["trucks.vehicles", "actualVolumeUnit", "trucks.$[o].vehicles.$[e].actualVolumeUnit"],
  ["trucks.vehicles", "enteredVolumeUnit", "trucks.$[o].vehicles.$[e].enteredVolumeUnit"],
  ["accreditedHaulers", "capacityUnit", "accreditedHaulers.$[e].capacityUnit"],
  ["accreditedHaulers.vehicles", "capacityUnit", "accreditedHaulers.$[o].vehicles.$[e].capacityUnit"],
  ["accreditedHaulers.vehicles", "actualVolumeUnit", "accreditedHaulers.$[o].vehicles.$[e].actualVolumeUnit"],
  ["accreditedHaulers.vehicles", "enteredVolumeUnit", "accreditedHaulers.$[o].vehicles.$[e].enteredVolumeUnit"],
  ["activeCellEntries", "unit", "activeCellEntries.$[e].unit"],
  ["closedCellEntries", "unit", "closedCellEntries.$[e].unit"],
];
// Unit fields directly on the record.
const TOP_LEVEL = [
  "baselineUnit", "currentCellVolumeUnit", "totalVolumeAcceptedUnit",
  "activeCellResidualUnit", "activeCellInertUnit", "activeCellHazardousUnit",
  "closedCellResidualUnit", "closedCellInertUnit", "closedCellHazardousUnit",
];

/** Fix stored units. Returns { [updatePath]: documents modified } for the paths that changed. */
async function repairVolumeUnits({ collection = DataSLF.collection } = {}) {
  const changed = {};
  for (const [arrayPath, field, updatePath] of TARGETS) {
    const bad = { $type: "string", $nin: VALID };
    const docFilter = { [arrayPath]: { $elemMatch: { [field]: bad } } };
    const passes = [
      [{ $set: { [updatePath]: "tons" } }, { ...bad, $regex: TON }],
      [{ $unset: { [updatePath]: "" } }, { $in: ["", " "] }],
      [{ $set: { [updatePath]: "m³" } }, bad],
    ];
    let modified = 0;
    for (const [update, match] of passes) {
      const arrayFilters = [{ [`e.${field}`]: match }];
      if (updatePath.includes("$[o]")) arrayFilters.push({ "o.vehicles": { $type: "array" } });
      const res = await collection.updateMany(docFilter, update, { arrayFilters });
      modified += res.modifiedCount || 0;
    }
    if (modified) changed[updatePath] = modified;
  }
  for (const field of TOP_LEVEL) {
    const bad = { $type: "string", $nin: VALID };
    const passes = [
      [{ $set: { [field]: "tons" } }, { ...bad, $regex: TON }],
      [{ $unset: { [field]: "" } }, { $in: ["", " "] }],
      [{ $set: { [field]: "m³" } }, bad],
    ];
    let modified = 0;
    for (const [update, match] of passes) modified += (await collection.updateMany({ [field]: match }, update)).modifiedCount || 0;
    if (modified) changed[field] = modified;
  }
  if (Object.keys(changed).length) {
    writeLog("warn", "data.units.repaired", {
      message: `Repaired volume units outside the schema enum: ${Object.entries(changed).map(([p, n]) => `${p} (${n})`).join(", ")}`,
      meta: changed,
    });
  }
  return changed;
}

module.exports = { repairVolumeUnits, TARGETS, TOP_LEVEL };

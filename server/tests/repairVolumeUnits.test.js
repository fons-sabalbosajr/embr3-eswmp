/**
 * The stored-unit repair (utils/repairVolumeUnits.js) must cover every volume
 * unit field the DataSLF schema restricts to the enum, or a "TONS" left in an
 * uncovered field still makes the next full save of that record fail.
 * The repair itself was checked against MongoDB 7 when it was written (it can't
 * run here without a database); this pins its coverage and its update shape.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const DataSLF = require("../models/DataSLF");
const { repairVolumeUnits, TARGETS, TOP_LEVEL } = require("../utils/repairVolumeUnits");

function enumUnitPaths(schema, prefix = "") {
  const out = [];
  schema.eachPath((p, type) => {
    const full = prefix ? `${prefix}.${p}` : p;
    if (type.schema) out.push(...enumUnitPaths(type.schema, full));
    else if (Array.isArray(type.enumValues) && type.enumValues.includes("tons")) out.push(full);
  });
  return out;
}

test("every enum-restricted unit field of DataSLF is repaired", () => {
  const covered = new Set([...TARGETS.map(([arrayPath, field]) => `${arrayPath}.${field}`), ...TOP_LEVEL]);
  const paths = enumUnitPaths(DataSLF.schema);
  assert.ok(paths.length >= 20, `found ${paths.length} unit paths`);
  for (const p of paths) assert.ok(covered.has(p), `not repaired: ${p}`);
});

test("updates match only invalid values and never fail on a missing vehicles array", async () => {
  const calls = [];
  const collection = { updateMany: async (filter, update, opts) => { calls.push({ filter, update, opts }); return { modifiedCount: 0 }; } };
  const changed = await repairVolumeUnits({ collection });
  assert.deepEqual(changed, {});
  assert.equal(calls.length, (TARGETS.length + TOP_LEVEL.length) * 3);
  for (const { update, opts } of calls.slice(0, TARGETS.length * 3)) {
    const path = Object.keys(update.$set || update.$unset)[0];
    assert.ok(!path.includes("$[]"), `no $[] in ${path}`);
    if (path.includes("$[o]")) assert.ok(opts.arrayFilters.some((f) => f["o.vehicles"]), path);
    const elem = opts.arrayFilters.find((f) => Object.keys(f)[0].startsWith("e."));
    const cond = Object.values(elem)[0];
    if (update.$set) assert.deepEqual(cond.$nin, ["tons", "m³", "m3"]);
  }
});

/**
 * Renaming a cell from Baseline Data → Edit Baseline renames the facility's
 * OFFICIAL cell (same as SLF Data Table → Cell Infrastructure) and pushes the new
 * name onto every stored copy.
 *
 * Run: npm test  (from server/)
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { planCellRenames, propagateCellRenames } = require("../utils/cellRenameCascade");

const FACILITY = {
  numberOfCell: 3,
  cellNames: ["", "North Cell", ""],
  cellStatuses: ["Active Cell", "Active Cell", "Active Cell"],
};

test("a rename replaces the official name, keeping the others", () => {
  const { names, renamed } = planCellRenames(FACILITY, [{ cellIndex: 0, name: "  Cell  Alpha " }]);
  assert.deepEqual(names, ["Cell Alpha", "North Cell", ""]);
  assert.deepEqual(renamed, [{ index: 0, from: "Cell 1", name: "Cell Alpha" }]);
});

test("re-sending the current name is not a rename", () => {
  assert.equal(planCellRenames(FACILITY, [{ cellIndex: 1, name: "North Cell" }]).renamed.length, 0);
  assert.equal(planCellRenames(FACILITY, [{ cellIndex: 2, name: "Cell 3" }]).renamed.length, 0);
});

test("names must stay unique within the facility", () => {
  assert.throws(() => planCellRenames(FACILITY, [{ cellIndex: 0, name: "north cell" }]), /unique/);
  // The derived "Cell 3" of an unnamed cell counts too.
  assert.throws(() => planCellRenames(FACILITY, [{ cellIndex: 0, name: "Cell 3" }]), /unique/);
});

test("invalid requests are refused before anything is written", () => {
  assert.throws(() => planCellRenames(FACILITY, [{ cellIndex: 7, name: "X" }]), /does not exist/);
  assert.throws(() => planCellRenames(FACILITY, [{ cellIndex: 0, name: "   " }]), /blank/);
  assert.throws(() => planCellRenames(FACILITY, [{ cellIndex: 0, name: "x".repeat(61) }]), /60/);
  assert.throws(
    () => planCellRenames(FACILITY, [{ cellIndex: 0, name: "A" }, { cellIndex: 0, name: "B" }]),
    /two different names/,
  );
});

test("the cascade rewrites trucks, vehicles and baseline rows by cellIndex", async () => {
  let ops = [];
  const DataSLF = { bulkWrite: async (o) => { ops = o; return { modifiedCount: 4 }; } };
  const modified = await propagateCellRenames(DataSLF, "fac1", [{ index: 0, name: "Cell Alpha" }]);
  assert.equal(modified, 4);
  const sets = ops.map((op) => Object.keys(op.updateMany.update.$set)[0]);
  assert.deepEqual(sets, [
    "trucks.$[t].cellName",
    "trucks.$[].vehicles.$[v].cellName",
    "activeCellEntries.$[e].cellName",
    "closedCellEntries.$[e].cellName",
  ]);
  ops.forEach((op) => assert.equal(op.updateMany.filter.slfGenerator, "fac1"));
});

test("both rename entry points share the one cascade", () => {
  const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
  assert.match(read("routes", "slfFacilities.js"), /propagateCellRenames\(DataSLF, record\._id, renamed\)/);
  const baselinePut = read("routes", "dataSLF.js");
  assert.match(baselinePut, /planCellRenames\(unitFacility, requestedRenames\)/);
  assert.match(baselinePut, /propagateCellRenames\(DataSLF, entry\.slfGenerator, cellRenamePlan\.renamed\)/);
});

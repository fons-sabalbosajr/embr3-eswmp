/**
 * Editing Waste in Cell from the SLF Data Table re-encodes the cell's BASELINE
 * share — it never stores a hand-typed override (occupancy calc v6).
 *
 * Run: npm test  (from server/)
 */
const test = require("node:test");
const assert = require("node:assert/strict");

const { planWasteInCellEdit } = require("../utils/wasteInCellEdit");
const { computeCellOccupancy, applyPreBaselineRule } = require("../utils/cellOccupancy");

const FACILITY = {
  numberOfCell: 3,
  cellNames: ["CELL 01", "CELL 02", "CELL 03"],
  cellStatuses: ["Active Cell", "Active Cell", "Used/Completed"],
  cellTypes: ["Residual", "Residual", "Residual"],
  cellCapacities: [1000, 1000, 1000],
  cellCapacityUnits: ["tons", "tons", "tons"],
  cellFillUnits: ["tons", "tons", "tons"],
};

const container = (cells = [], closed = []) => ({
  _id: "base",
  createdAt: new Date("2026-01-01"),
  baselineUnit: "tons",
  totalVolumeAccepted: 5000,
  activeCellEntries: cells,
  closedCellEntries: closed,
  trucks: [],
});

const submission = (id, volume, cellIndex, at = "2026-03-01") => ({
  _id: id,
  status: "acknowledged",
  baselineUnit: "tons",
  createdAt: new Date(at),
  dateOfDisposal: new Date(at),
  trucks: [{ actualVolume: volume, actualVolumeUnit: "tons", wasteType: "Residual", cellIndex, vehicles: [] }],
});

/** Recompute exactly as refreshFacilityCellOccupancy does, with the plan applied. */
function recompute(entries, plan) {
  const applied = entries.map((e) =>
    e._id === plan.baselineId
      ? { ...e, activeCellEntries: plan.activeCellEntries, closedCellEntries: plan.closedCellEntries }
      : e,
  );
  const { counted } = applyPreBaselineRule(applied, { exclude: true });
  return computeCellOccupancy(FACILITY, counted, { unitSource: applied });
}

test("raising Waste in Cell raises that cell's baseline share and nothing else", () => {
  const entries = [
    submission("s1", 100, 0),
    container([{ cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" }]),
  ];
  const plan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 0, value: 650, unit: "tons" }] });
  assert.equal(plan.cells[0].before, 500);
  assert.equal(plan.cells[0].after, 650);
  assert.equal(plan.activeCellEntries[0].volume, 550, "650 − 100 approved");
  assert.equal(recompute(entries, plan).cellFillValues[0], 650, "the formula itself now yields the typed figure");
  assert.equal(plan.baselineChanges.length, 1);
});

test("a cell with no baseline row gets one, bound to the cell", () => {
  const entries = [container([{ cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" }])];
  const plan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 1, value: 300 }] });
  const added = plan.activeCellEntries.find((e) => e.cellIndex === 1);
  assert.ok(added, "added to active entries for an active cell");
  assert.equal(added.volume, 300);
  assert.equal(plan.baselineChanges[0].created, true);
  // A closed cell's new row goes to the closed list.
  const closedPlan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 2, value: 50 }] });
  assert.equal(closedPlan.closedCellEntries.find((e) => e.cellIndex === 2)?.volume, 50);
});

test("cannot go below the cell's approved submissions", () => {
  const entries = [
    submission("s1", 100, 0),
    container([{ cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" }]),
  ];
  assert.throws(
    () => planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 0, value: 50 }] }),
    (err) => err.code === "BELOW_SUBMITTED" && err.details.minimum === 100,
  );
});

test("lowering takes the volume off the cell's own rows", () => {
  const entries = [container([{ cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" }])];
  const plan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 0, value: 0 }] });
  assert.equal(plan.activeCellEntries[0].volume, 0);
  assert.equal(plan.cells[0].after, 0);
});

test("unit conversion: a figure typed in m³ lands in tons", () => {
  const entries = [container([{ cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" }])];
  const plan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 0, value: 400, unit: "m³" }] });
  assert.notEqual(plan.cells[0].after, 400, "converted, not relabelled");
  assert.equal(plan.unit, "tons");
});

test("no baseline → refused, nothing invented", () => {
  assert.throws(
    () => planWasteInCellEdit({ facility: FACILITY, entries: [submission("s1", 100, 0)], edits: [{ index: 0, value: 200 }] }),
    (err) => err.code === "NO_BASELINE",
  );
});

test("legacy Residual/Inert-total baseline is not silently dropped", () => {
  const legacy = { ...container([]), activeCellResidualVolume: 700, activeCellResidualUnit: "tons" };
  assert.throws(
    () => planWasteInCellEdit({ facility: FACILITY, entries: [legacy], edits: [{ index: 1, value: 900 }] }),
    (err) => err.code === "LEGACY_BASELINE",
  );
});

test("a pre-baseline cutoff shift is reported, and the target is still met", () => {
  // The container COPIED the figures of an earlier submission, so the cutoff is
  // that earlier date and the March submission counts. Editing makes it a
  // re-encoding dated at the container — the plan must converge anyway and
  // report any other cell that moved.
  const cells = [
    { cellIndex: 0, cellName: "CELL 01", wasteType: "Residual", volume: 400, unit: "tons" },
    { cellIndex: 1, cellName: "CELL 02", wasteType: "Residual", volume: 200, unit: "tons" },
  ];
  const early = {
    ...submission("s0", 0.0001, 0, "2025-06-01"),
    totalVolumeAccepted: 5000,
    activeCellEntries: cells,
  };
  const late = { ...container(cells), createdAt: new Date("2026-05-01") };
  const entries = [late, submission("s1", 50, 1, "2026-03-01"), early];
  const plan = planWasteInCellEdit({ facility: FACILITY, entries, edits: [{ index: 0, value: 450 }] });
  assert.equal(plan.cells[0].after, 450);
  assert.equal(recompute(entries, plan).cellFillValues[0], 450);
  assert.ok(Array.isArray(plan.sideEffectCells));
  if (plan.cells[1].after !== plan.cells[1].before) {
    assert.ok(plan.sideEffectCells.some((c) => c.index === 1), "the moved cell is surfaced to the admin");
  }
});

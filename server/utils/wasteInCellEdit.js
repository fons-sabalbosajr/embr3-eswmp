/**
 * Editing "Waste in Cell" from the SLF Data Table.
 *
 * Waste in Cell is DERIVED — baseline + approved submissions (occupancy calc v6,
 * utils/cellOccupancy.js). A typed figure used to REPLACE that and hid the
 * baseline and every approval (Porac), so a hand-typed override is never stored.
 *
 * What an admin edit does instead: it RE-ENCODES THE CELL'S BASELINE SHARE so the
 * formula itself produces the figure typed. The baseline is the one input an admin
 * may legitimately correct; submissions are facts and are never touched. Because
 * the change lives in the baseline, every reader (Facility Details, Cell
 * Infrastructure, SLF Dashboard gauges, the portal Baseline tab and its capacity
 * gauges) shows the same number with no special case.
 *
 * Side effect worth surfacing — and the reason this is planned as a DRY RUN first:
 * the pre-baseline rule dates its cutoff from a fingerprint of the baseline's cell
 * volumes (baselineFingerprint). Changing a volume makes the baseline a
 * "re-encoding", which can move the cutoff and change which older submissions
 * count — in OTHER cells too. The plan therefore reports every cell's before/after
 * and the excluded-submission count, so the admin sees all of it before saving.
 *
 * Pure: no database access, so the rule is testable on plain objects.
 */
const {
  computeCellOccupancy,
  applyPreBaselineRule,
  chooseBaselineEntry,
  placeBaselineEntries,
  isActiveCellStatus,
  normalizeCellStatus,
  isHazardousCell,
} = require("./cellOccupancy");
const { convertVolume } = require("./volumeUnits");

const EPSILON = 0.0005;
const MAX_PASSES = 5;
const round3 = (value) => Math.round(Number(value || 0) * 1000) / 1000;

class WasteInCellEditError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.statusCode = 400;
    this.details = details;
  }
}

function cellCountOf(facility) {
  return Math.max(
    Number(facility?.numberOfCell || 0),
    facility?.cellNames?.length || 0,
    facility?.cellStatuses?.length || 0,
    facility?.cellCapacities?.length || 0,
    1,
  );
}

function cellLabel(facility, index) {
  return String(facility?.cellNames?.[index] || "").trim() || `Cell ${index + 1}`;
}

/** The minimal row shape placeBaselineEntries reads (same as computeCellOccupancy builds). */
function placementRows(facility) {
  return Array.from({ length: cellCountOf(facility) }, (_, index) => ({
    index,
    status: normalizeCellStatus(facility?.cellStatuses?.[index]),
    hazardous: isHazardousCell(facility?.cellTypes?.[index] || "Residual"),
  }));
}

const hasLegacyScalars = (baseline) =>
  ["activeCellResidualVolume", "activeCellInertVolume", "activeCellHazardousVolume"].some(
    (field) => Number(baseline?.[field] || 0) > 0,
  );

function cloneBaseline(baseline) {
  return {
    ...baseline,
    activeCellEntries: (baseline?.activeCellEntries || []).map((entry) => ({ ...entry })),
    closedCellEntries: (baseline?.closedCellEntries || []).map((entry) => ({ ...entry })),
  };
}

/**
 * Plan an edit.
 *
 * @param {object}   args.facility  SlfFacility (cells + unit fields)
 * @param {object[]} args.entries   every DataSLF record refreshFacilityCellOccupancy reads
 * @param {boolean}  args.excludePreBaseline  App Settings toggle
 * @param {Array<{index:number,value:number,unit?:string}>} args.edits
 * @returns plan (see bottom)
 */
function planWasteInCellEdit({ facility, entries = [], excludePreBaseline = true, edits = [] }) {
  const cellCount = cellCountOf(facility);
  const run = (list) => {
    const { counted, excludedCount } = applyPreBaselineRule(list, { exclude: excludePreBaseline });
    return { occ: computeCellOccupancy(facility, counted, { unitSource: list }), excludedCount };
  };

  const before = run(entries);
  const unit = before.occ.unit;

  const baseline = chooseBaselineEntry(entries);
  if (!baseline) {
    throw new WasteInCellEditError(
      "NO_BASELINE",
      "This SLF has no baseline yet, so there is no baseline share to adjust. Encode the baseline first (SLF Portal → Baseline, or Baseline Data → Edit), then set Waste in Cell.",
    );
  }
  const baselineId = String(baseline._id || "");

  // Normalise + validate the request.
  const wanted = new Map();
  for (const edit of Array.isArray(edits) ? edits : []) {
    const index = Number(edit?.index);
    if (!Number.isInteger(index) || index < 0 || index >= cellCount) {
      throw new WasteInCellEditError("BAD_CELL", `Cell index ${edit?.index} is out of range.`);
    }
    const raw = Number(edit?.value);
    if (edit?.value === null || edit?.value === "" || !Number.isFinite(raw) || raw < 0) {
      throw new WasteInCellEditError("BAD_VALUE", `${cellLabel(facility, index)}: enter a Waste in Cell of 0 or more.`);
    }
    const converted = convertVolume(raw, edit?.unit || unit, unit);
    if (converted === null) {
      throw new WasteInCellEditError("BAD_UNIT", `${cellLabel(facility, index)}: unit "${edit?.unit}" cannot be converted to ${unit}.`);
    }
    wanted.set(index, round3(converted));
  }
  if (!wanted.size) throw new WasteInCellEditError("NO_EDITS", "No Waste in Cell change to apply.");

  const draft = cloneBaseline(baseline);
  const rows = placementRows(facility);
  const created = []; // { list, position } of rows this edit added
  const withDraft = () => entries.map((entry) => (String(entry._id || "") === baselineId ? draft : entry));

  // Adjust one cell's baseline share by `delta` (in `unit`).
  const adjustCell = (index, delta) => {
    const placement = placeBaselineEntries(facility, rows, draft);
    const mapped = [
      ...placement.active.map((cell, position) => ({ list: "activeCellEntries", position, cell })),
      ...placement.closed.map((cell, position) => ({ list: "closedCellEntries", position, cell })),
    ].filter((ref) => ref.cell === index);
    const rowOf = (ref) => draft[ref.list][ref.position];
    const unitOf = (row) => row.unit || draft.baselineUnit || unit;

    if (delta > 0) {
      if (mapped.length) {
        const row = rowOf(mapped[mapped.length - 1]);
        const inRowUnit = convertVolume(delta, unit, unitOf(row)) ?? delta;
        row.volume = round3(Number(row.volume || 0) + inRowUnit);
        return;
      }
      const active = isActiveCellStatus(rows[index]?.status);
      // A baseline kept only as the legacy Residual/Inert/Hazardous totals is
      // counted ONLY while it has no active cell rows — adding the first one would
      // silently drop those totals from every cell.
      if (active && !draft.activeCellEntries.length && hasLegacyScalars(draft)) {
        throw new WasteInCellEditError(
          "LEGACY_BASELINE",
          "This SLF's baseline is still stored as Residual/Inert totals, not per-cell entries. Convert it to cell entries in Baseline Data → Edit first, then set Waste in Cell.",
        );
      }
      const list = active ? "activeCellEntries" : "closedCellEntries";
      draft[list].push({
        cellIndex: index,
        cellName: cellLabel(facility, index),
        wasteType: isHazardousCell(facility?.cellTypes?.[index]) ? "Treated Hazardous Waste" : "Residual",
        volume: round3(delta),
        unit,
      });
      created.push({ list, position: draft[list].length - 1 });
      return;
    }

    // delta < 0: take it off the cell's rows, newest first.
    let remaining = -delta;
    for (let k = mapped.length - 1; k >= 0 && remaining > EPSILON; k -= 1) {
      const row = rowOf(mapped[k]);
      const inUnit = convertVolume(Number(row.volume || 0), unitOf(row), unit) ?? Number(row.volume || 0);
      const take = Math.min(inUnit, remaining);
      const left = inUnit - take;
      row.volume = round3(convertVolume(left, unit, unitOf(row)) ?? left);
      remaining -= take;
    }
    if (remaining > EPSILON) {
      throw new WasteInCellEditError(
        "NOT_ADJUSTABLE",
        `${cellLabel(facility, index)}: its baseline share cannot be reduced that far from here — part of it comes from the legacy Residual/Inert totals. Correct it in Baseline Data → Edit.`,
      );
    }
  };

  // Converge: a changed baseline can move the pre-baseline cutoff, which changes
  // the submitted part — so re-run until every requested cell reads its target.
  let current = before;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    let changed = false;
    for (const [index, target] of wanted) {
      const row = current.occ.rows[index];
      const diff = target - row.total;
      if (Math.abs(diff) <= EPSILON) continue;
      const submittedHere = round3(row.total - row.baseline);
      if (target + EPSILON < submittedHere) {
        throw new WasteInCellEditError(
          "BELOW_SUBMITTED",
          `${cellLabel(facility, index)}: Waste in Cell cannot be lower than its approved submissions (${submittedHere.toLocaleString()} ${unit}). The baseline share can only go down to 0 — to go lower, revert or correct the submissions themselves.`,
          { index, minimum: submittedHere, unit },
        );
      }
      adjustCell(index, diff);
      changed = true;
    }
    if (!changed) break;
    current = run(withDraft());
  }
  for (const [index, target] of wanted) {
    if (Math.abs(current.occ.rows[index].total - target) > 0.01) {
      throw new WasteInCellEditError(
        "NO_CONVERGE",
        `${cellLabel(facility, index)}: could not reach ${target.toLocaleString()} ${unit} by adjusting the baseline (it settles at ${round3(current.occ.rows[index].total).toLocaleString()} ${unit}). Correct the baseline in Baseline Data → Edit instead.`,
      );
    }
  }

  // ── What changed, for the confirmation dialog ──
  const describeRow = (row) => ({
    cellName: row?.cellName || "",
    volume: round3(row?.volume),
    unit: row?.unit || draft.baselineUnit || unit,
  });
  const baselineChanges = [];
  ["activeCellEntries", "closedCellEntries"].forEach((list) => {
    draft[list].forEach((row, position) => {
      const isNew = created.some((c) => c.list === list && c.position === position);
      const original = isNew ? null : baseline[list]?.[position];
      if (!isNew && round3(original?.volume) === round3(row.volume)) return;
      baselineChanges.push({
        list: list === "activeCellEntries" ? "Active cell entries" : "Closed cell entries",
        position,
        created: isNew,
        cellName: row.cellName || cellLabel(facility, row.cellIndex ?? 0),
        from: isNew ? null : describeRow(original).volume,
        to: round3(row.volume),
        unit: describeRow(row).unit,
      });
    });
  });

  const cells = before.occ.rows.map((row, index) => {
    const after = current.occ.rows[index];
    return {
      index,
      cellName: cellLabel(facility, index),
      requested: wanted.has(index),
      before: round3(row.total),
      after: round3(after.total),
      baselineBefore: round3(row.baseline),
      baselineAfter: round3(after.baseline),
      submittedBefore: round3(row.submitted),
      submittedAfter: round3(after.submitted),
      capacity: facility?.cellCapacities?.[index] ?? null,
    };
  });

  return {
    unit,
    baselineId,
    baselineIsContainer: !(baseline.trucks || []).length,
    cells,
    // Cells NOT edited whose figure still moved (pre-baseline cutoff change).
    sideEffectCells: cells.filter((c) => !c.requested && Math.abs(c.after - c.before) > EPSILON),
    baselineChanges,
    excludedBefore: before.excludedCount,
    excludedAfter: current.excludedCount,
    totalBefore: round3(before.occ.totalVolume),
    totalAfter: round3(current.occ.totalVolume),
    // The arrays to persist (raw — the route binds/converts them on save).
    activeCellEntries: draft.activeCellEntries,
    closedCellEntries: draft.closedCellEntries,
  };
}

module.exports = { planWasteInCellEdit, WasteInCellEditError };

/**
 * Push a facility cell rename onto the stored cell-name COPIES.
 *
 * Every record links to a cell by `cellIndex` (canonical) and also stores a
 * `cellName` copy. Views that resolve by index already follow a rename; the
 * copies do not — so exports, reports and history tables read the old label
 * until they are rewritten. Keyed on cellIndex, never on the old name, so a cell
 * renamed twice (or two cells that once shared a label) can't be confused.
 *
 * Shared by the two places a cell can be renamed:
 *   • SLF Data Table → Edit → Cell Infrastructure  (PUT /slf-facilities/:id)
 *   • Baseline Data → Edit Baseline               (PUT /data-slf/baselines/:id)
 *
 * @param {object}   DataSLF   the model (passed in to keep this free of requires cycles)
 * @param {*}        facilityId
 * @param {Array<{index:number,name:string}>} renamed
 * @returns {Promise<number>} documents modified
 */
async function propagateCellRenames(DataSLF, facilityId, renamed = []) {
  if (!facilityId || !renamed.length) return 0;
  const ops = [];
  for (const { index, name } of renamed) {
    // Truck-level placement.
    ops.push({
      updateMany: {
        filter: { slfGenerator: facilityId, "trucks.cellIndex": index },
        update: { $set: { "trucks.$[t].cellName": name } },
        arrayFilters: [{ "t.cellIndex": index }],
      },
    });
    // Per-vehicle placement (a truck can split its load across cells).
    ops.push({
      updateMany: {
        filter: { slfGenerator: facilityId, "trucks.vehicles.cellIndex": index },
        update: { $set: { "trucks.$[].vehicles.$[v].cellName": name } },
        arrayFilters: [{ "v.cellIndex": index }],
      },
    });
    // Baseline cell rows (containers and the baseline copies on submissions).
    for (const list of ["activeCellEntries", "closedCellEntries"]) {
      ops.push({
        updateMany: {
          filter: { slfGenerator: facilityId, [`${list}.cellIndex`]: index },
          update: { $set: { [`${list}.$[e].cellName`]: name } },
          arrayFilters: [{ "e.cellIndex": index }],
        },
      });
    }
  }
  const result = await DataSLF.bulkWrite(ops, { ordered: false });
  return result?.modifiedCount ?? 0;
}

/**
 * Validate a set of admin cell renames against a facility's cells.
 * Returns { names, renamed } — the full next cellNames array and the changes —
 * or throws an Error with statusCode 400.
 */
function planCellRenames(facility, requested = []) {
  const fail = (message) => Object.assign(new Error(message), { statusCode: 400 });
  const count = Math.max(
    Number(facility?.numberOfCell || 0),
    facility?.cellNames?.length || 0,
    facility?.cellStatuses?.length || 0,
    facility?.cellCapacities?.length || 0,
  );
  const names = Array.from({ length: count }, (_, i) => String(facility?.cellNames?.[i] || "").trim());
  const effective = (i) => names[i] || `Cell ${i + 1}`;
  const byIndex = new Map();
  for (const item of Array.isArray(requested) ? requested : []) {
    const index = Number(item?.cellIndex);
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw fail(`Cell #${Number(item?.cellIndex) + 1 || "?"} does not exist on this facility.`);
    }
    const name = String(item?.name ?? "").replace(/\s+/g, " ").trim();
    if (!name) throw fail(`Cell ${index + 1}: a cell name cannot be blank.`);
    if (name.length > 60) throw fail(`Cell ${index + 1}: cell names are limited to 60 characters.`);
    if (byIndex.has(index) && byIndex.get(index) !== name) {
      throw fail(`${effective(index)} was given two different names ("${byIndex.get(index)}" and "${name}"). Use one name per cell.`);
    }
    byIndex.set(index, name);
  }
  const renamed = [];
  byIndex.forEach((name, index) => {
    const from = effective(index);
    if (name === from) return; // no change
    names[index] = name;
    renamed.push({ index, from, name });
  });
  // Names identify cells for legacy rows that carry no index, so two cells may
  // not answer to the same one.
  const seen = new Map();
  for (let i = 0; i < count; i += 1) {
    const key = effective(i).toLowerCase();
    if (seen.has(key)) {
      throw fail(`"${effective(i)}" is already the name of ${seen.get(key) === i ? "this cell" : `cell #${seen.get(key) + 1}`}. Cell names must be unique within the facility.`);
    }
    seen.set(key, i);
  }
  return { names, renamed };
}

module.exports = { propagateCellRenames, planCellRenames };

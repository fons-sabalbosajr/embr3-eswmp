// ── Changing units on a REVERTED submission (pure) ──
//
// Every unit in Data Entry is read-only: the Unit of Measurement is declared by
// EMB on the SLF record. A reverted submission is the one exception. It may have
// been filed before EMB changed the facility's unit (e.g. tons → m³ after an ECC
// amendment), so its transport entries are still in the old unit. Edit &
// Resubmit therefore lets the operator change the units of THAT submission's
// transport entries — all of them at once (the Unit of Measurement control), or
// one waste volume / truck capacity at a time (the transport entry editor).
//
// A unit change is always a CONVERSION, never a relabel: 10 tons → 20 m³, with
// the system factor (1 m³ = 0.5 tons — utils/volumeUnits.js). For a waste volume
// the figure as filed stays on the row as `enteredVolume`/`enteredVolumeUnit`
// (the server recomputes `actualVolume` from it — server/utils/enteredVolume.js),
// so EMB can still see what was originally submitted, and converting back lands
// on that figure exactly.
import { convertVolume, normalizeUnit } from "../../utils/volumeUnits.js";

const round3 = (n) => Math.round(n * 1000) / 1000;
const positive = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const withoutEntered = (row) => {
  const rest = { ...row };
  delete rest.enteredVolume;
  delete rest.enteredVolumeUnit;
  return rest;
};
const result = (row, changed = false, skipped = false) => ({ row, changed, skipped });

/**
 * A row's WASTE VOLUME (`actualVolume` / `actualVolumeUnit`) converted to `toUnit`.
 * @returns {{ row: object, changed: boolean, skipped: boolean }}
 *   `skipped` = the row has a volume whose unit is unknown, so it is left alone
 *   rather than guessed.
 */
export function rowToUnit(row, toUnit, fallbackUnit) {
  const to = normalizeUnit(toUnit);
  if (!row || typeof row !== "object" || !to) return result(row);
  const from = normalizeUnit(row.actualVolumeUnit || fallbackUnit);
  const volume = positive(row.actualVolume);
  if (from === to) return result({ ...row, actualVolumeUnit: to });
  // No volume → nothing to convert, just the label.
  if (volume === null) return result({ ...withoutEntered(row), actualVolumeUnit: to });
  // A volume of unknown unit is never guessed.
  if (!from) return result(row, false, true);
  // Convert from the figure as originally filed when the row still has it, so a
  // tons → m³ → tons round trip lands back on it exactly.
  const enteredFrom = normalizeUnit(row.enteredVolumeUnit);
  const entered = positive(row.enteredVolume);
  if (enteredFrom && entered !== null) {
    if (enteredFrom === to) {
      return result({ ...withoutEntered(row), actualVolume: entered, actualVolumeUnit: to }, true);
    }
    const converted = convertVolume(entered, enteredFrom, to);
    if (converted !== null) {
      return result({ ...row, actualVolume: round3(converted), actualVolumeUnit: to }, true);
    }
  }
  const converted = convertVolume(volume, from, to);
  if (converted === null) return result(row, false, true);
  return result(
    {
      ...row,
      actualVolume: round3(converted),
      actualVolumeUnit: to,
      enteredVolume: volume,
      enteredVolumeUnit: from,
    },
    true,
  );
}

/**
 * A row's CAPACITY converted to `toUnit` — `truckCapacity`/`truckCapacityUnit`
 * on a truck, `capacity`/`capacityUnit` on a vehicle.
 */
export function capacityToUnit(row, toUnit, fallbackUnit, keys = { value: "capacity", unit: "capacityUnit" }) {
  const to = normalizeUnit(toUnit);
  if (!row || typeof row !== "object" || !to) return result(row);
  const from = normalizeUnit(row[keys.unit] || fallbackUnit);
  const value = positive(row[keys.value]);
  if (from === to) return result({ ...row, [keys.unit]: to });
  if (value === null) return result({ ...row, [keys.unit]: to });
  if (!from) return result(row, false, true);
  const converted = convertVolume(value, from, to);
  if (converted === null) return result(row, false, true);
  return result({ ...row, [keys.value]: round3(converted), [keys.unit]: to }, true);
}

const TRUCK_CAPACITY = { value: "truckCapacity", unit: "truckCapacityUnit" };

/**
 * One unit field of a vehicle in the transport entry editor, converted.
 * `field` is "actualVolumeUnit" (waste volume) or "capacityUnit" (truck capacity).
 */
export function vehicleUnitChange(vehicle, field, toUnit, fallbackUnit) {
  return field === "capacityUnit"
    ? capacityToUnit(vehicle, toUnit, fallbackUnit)
    : rowToUnit(vehicle, toUnit, fallbackUnit);
}

/**
 * An entry's total waste volume, from its vehicles, in ONE unit — the first
 * filled vehicle's. Vehicles may differ while a reverted entry is corrected, and
 * adding tons to m³ as plain numbers is exactly the error this module prevents.
 * @returns {{ total: number, unit: string, unconvertible: boolean }}
 */
export function rollupVehicleVolume(vehicles, fallbackUnit) {
  const filled = (Array.isArray(vehicles) ? vehicles : []).filter((v) => v && v.actualVolume != null && v.actualVolume !== "");
  const unit = normalizeUnit(filled[0]?.actualVolumeUnit || fallbackUnit) || normalizeUnit(fallbackUnit);
  let unconvertible = false;
  const total = filled.reduce((sum, v) => {
    const n = Number(v.actualVolume || 0);
    if (!n) return sum;
    const converted = convertVolume(n, v.actualVolumeUnit || unit, unit);
    if (converted === null) {
      unconvertible = true;
      return sum + n;
    }
    return sum + converted;
  }, 0);
  return { total: round3(total), unit, unconvertible };
}

/**
 * Every unit on every transport entry — waste volumes AND truck capacities, on
 * the truck and on each vehicle — converted to `toUnit`. A truck whose vehicles
 * carry the volumes gets its total re-derived from them, so the two cannot
 * disagree (the server applies the same rule).
 * @returns {{ trucks: object[], changed: number, skipped: number }}
 */
export function trucksToUnit(trucks, toUnit, fallbackUnit) {
  let changed = 0;
  let skipped = 0;
  const tally = (r) => {
    if (r.changed) changed += 1;
    if (r.skipped) skipped += 1;
    return r.row;
  };
  const to = normalizeUnit(toUnit);
  const next = (Array.isArray(trucks) ? trucks : []).map((truck) => {
    if (!truck || typeof truck !== "object" || !to) return truck;
    const truckUnit = truck.actualVolumeUnit || fallbackUnit;
    const truckCapUnit = truck.truckCapacityUnit || fallbackUnit;
    const vehicles = Array.isArray(truck.vehicles) ? truck.vehicles : [];
    const vehiclesCarryVolume = vehicles.some((v) => positive(v?.actualVolume) !== null);
    const movedVehicles = vehicles.map((v) => {
      const volume = rowToUnit(v, to, truckUnit);
      const moved = vehiclesCarryVolume ? tally(volume) : volume.row;
      return tally(capacityToUnit(moved, to, truckCapUnit));
    });
    let moved = tally(capacityToUnit(truck, to, fallbackUnit, TRUCK_CAPACITY));
    if (!vehiclesCarryVolume) {
      moved = tally(rowToUnit(moved, to, fallbackUnit));
      return { ...moved, vehicles: movedVehicles };
    }
    const rollup = rollupVehicleVolume(movedVehicles, to);
    // A vehicle left in an unknown unit means the total cannot be re-derived in
    // the new one — the truck keeps its own figure and label.
    if (rollup.unconvertible) return { ...moved, vehicles: movedVehicles };
    return {
      ...withoutEntered(moved),
      actualVolume: rollup.total,
      actualVolumeUnit: to,
      vehicles: movedVehicles,
    };
  });
  return { trucks: next, changed, skipped };
}

/**
 * The single unit the entries' waste volumes are in, or "" when they are mixed
 * (or empty). Vehicles count — a truck's own label can lag behind its vehicles'.
 */
export function entriesUnit(trucks, fallbackUnit) {
  const units = new Set();
  (Array.isArray(trucks) ? trucks : []).forEach((truck) => {
    const truckUnit = normalizeUnit(truck?.actualVolumeUnit || fallbackUnit);
    const vehicles = Array.isArray(truck?.vehicles) ? truck.vehicles : [];
    const withVolume = vehicles.filter((v) => positive(v?.actualVolume) !== null);
    if (withVolume.length) {
      withVolume.forEach((v) => units.add(normalizeUnit(v.actualVolumeUnit || truckUnit)));
    } else {
      units.add(truckUnit);
    }
  });
  units.delete("");
  return units.size === 1 ? [...units][0] : "";
}

/**
 * Units made explicit on a loaded record. A row with no unit inherited the
 * record's, and must keep it once the form switches to the facility's unit —
 * otherwise an unlabelled tons figure would silently be read as m³.
 */
export function stampEntryUnits(trucks, recordUnit) {
  const unit = normalizeUnit(recordUnit);
  if (!unit) return Array.isArray(trucks) ? trucks : [];
  return (Array.isArray(trucks) ? trucks : []).map((truck) => {
    if (!truck || typeof truck !== "object") return truck;
    const truckUnit = truck.actualVolumeUnit || unit;
    return {
      ...truck,
      actualVolumeUnit: truckUnit,
      truckCapacityUnit: truck.truckCapacityUnit || unit,
      vehicles: (Array.isArray(truck.vehicles) ? truck.vehicles : []).map((v) => ({
        ...v,
        actualVolumeUnit: v?.actualVolumeUnit || truckUnit,
        capacityUnit: v?.capacityUnit || truck.truckCapacityUnit || unit,
      })),
    };
  });
}

/**
 * Bring stored baseline CONTAINERS onto their facility's declared unit.
 *
 * When an admin changes an SLF's unit (e.g. an amended ECC moves it from tons to
 * m³), the facility record changes but the baseline the portal saved keeps the
 * old unit on Total Volume Accepted, the flat volumes, the cell entries and
 * `baselineUnit`. That stale `baselineUnit` is what kept the portal showing
 * "tons" after Maria Aurora became m³. New unit changes are now carried over by
 * the facility save (routes/slfFacilities.js → convertBaselineContainersToFacilityUnit)
 * and the reads convert on the fly; this script repairs the containers that were
 * left behind before that.
 *
 * Only truck-less baseline containers are touched — submissions keep their own
 * per-truck measured units. Quantity-preserving (tons = m³ × 0.5): figures are
 * CONVERTED, never relabelled, so occupancy totals do not move. A figure whose
 * unit is unknown is left as is.
 *
 *   node scripts/normalizeBaselineScalarUnits.js              # dry run (default)
 *   node scripts/normalizeBaselineScalarUnits.js --slf=<id>   # one facility
 *   node scripts/normalizeBaselineScalarUnits.js --apply      # write
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const DataSLF = require("../models/DataSLF");
const SlfFacility = require("../models/SlfFacility");
const {
  BASELINE_SCALAR_FIELDS,
  FACILITY_CELL_UNIT_SELECT,
  normalizeBaselineScalarUnits,
  normalizeBaselineEntryUnits,
} = require("../utils/baselineCellEntries");

const MONGODB_DNS_SERVERS = (process.env.MONGODB_DNS_SERVERS || "8.8.8.8,1.1.1.1")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const APPLY = process.argv.includes("--apply");
const SLF_ARG = (process.argv.find((a) => a.startsWith("--slf=")) || "").slice("--slf=".length);
const SCALAR_KEYS = ["baselineUnit", ...BASELINE_SCALAR_FIELDS.flat()];

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await connectMongo(uri, { dnsServers: MONGODB_DNS_SERVERS });

  const filter = {
    deletedAt: null,
    slfGenerator: SLF_ARG ? new mongoose.Types.ObjectId(SLF_ARG) : { $ne: null },
    $or: [{ trucks: { $exists: false } }, { trucks: { $size: 0 } }],
  };
  const containers = await DataSLF.find(filter)
    .setOptions({ includeHiddenYears: true, includeNonOperationalSlf: true })
    .select(`slfGenerator slfName ${SCALAR_KEYS.join(" ")} activeCellEntries closedCellEntries`)
    .lean();

  const facilityIds = [...new Set(containers.map((r) => String(r.slfGenerator)))];
  const facilities = await SlfFacility.find({ _id: { $in: facilityIds } })
    .setOptions({ includeHiddenYears: true })
    .select(`lgu ${FACILITY_CELL_UNIT_SELECT} baselineUnit`)
    .lean();
  const facilityById = new Map(facilities.map((f) => [String(f._id), f]));

  const pending = [];
  for (const doc of containers) {
    const facility = facilityById.get(String(doc.slfGenerator));
    if (!facility) continue;
    const scalars = normalizeBaselineScalarUnits(doc, facility);
    const set = {};
    const changes = [];
    SCALAR_KEYS.forEach((key) => {
      if (scalars[key] !== doc[key]) {
        set[key] = scalars[key];
        changes.push(`${key}: ${doc[key]} → ${scalars[key]}`);
      }
    });
    ["activeCellEntries", "closedCellEntries"].forEach((key) => {
      const rows = Array.isArray(doc[key]) ? doc[key] : [];
      if (!rows.length) return;
      const next = normalizeBaselineEntryUnits(rows, facility);
      next.forEach((row, i) => {
        if (row !== rows[i]) changes.push(`${key}[${i}]: ${rows[i].volume} ${rows[i].unit} → ${row.volume} ${row.unit}`);
      });
      if (next.some((row, i) => row !== rows[i])) set[key] = next;
    });
    if (!changes.length) continue;
    console.log(`  ${facility.lgu || doc.slfName} [${doc._id}]`);
    changes.forEach((c) => console.log(`      ${c}`));
    pending.push({ _id: doc._id, set });
  }

  console.log(`\n${APPLY ? "APPLYING" : "DRY-RUN"} — baseline container unit merge`);
  console.log(`  Containers examined: ${containers.length}`);
  console.log(`  Containers to write: ${pending.length}`);

  if (APPLY && pending.length) {
    const ops = pending.map((p) => ({ updateOne: { filter: { _id: p._id }, update: { $set: p.set } } }));
    const result = await DataSLF.bulkWrite(ops, { ordered: false });
    console.log(`  Written:             ${result.modifiedCount}`);
  } else if (!APPLY) {
    console.log("\n  Nothing written. Re-run with --apply to merge.");
  }
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

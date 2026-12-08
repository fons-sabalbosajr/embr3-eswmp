/**
 * Repair: put back an SLF's accredited-hauler roster after its baseline
 * containers were emptied.
 *
 * What happened
 * -------------
 * Release 1.13.0 made Baseline Data → Edit Baseline write the edit onto the
 * clicked record AND every live baseline-only container (the records the SLF
 * Portal reads). The modal sends the whole hauler list it was opened with, and
 * that list comes from the ADMIN row — the newest volume-free record, which for
 * a facility whose trips record volume per vehicle can be a submission that
 * carries no roster at all. Saving the edit then wrote `accreditedHaulers: []`
 * over every container, and the portal (which treats a container as the only
 * authority on the roster) showed no accredited haulers. Pampanga PWS lost its
 * roster this way.
 *
 * The roster itself was never gone: it is copied onto every one of the SLF's
 * records (see mergeAccreditedHaulerCopies in routes/dataSLF.js), so the
 * submissions still carry it.
 *
 * What this does
 * --------------
 * For every facility whose live containers ALL have an empty roster while a live
 * submission of the same facility still carries one, the newest such copy —
 * vehicles and private-sector clients included — is written back onto the empty
 * containers.
 *
 * Why "all containers empty" is safe to treat as a loss: a facility with no
 * accredited haulers cannot file a transport entry (submissions are checked
 * against the roster), so an SLF that HAS submissions with a roster and now has
 * none is a wiped roster, not a choice. A facility where any container still
 * holds a hauler is left alone — that container is the operator's real list,
 * deletions included.
 *
 * Guarantees
 * ----------
 *   • Only baseline-only containers are written, and only their
 *     `accreditedHaulers`. Submissions, cell entries, volumes and timestamps of
 *     other records are untouched. Nothing is deleted.
 *   • The write is conditional on the container's roster still being empty, so a
 *     portal save that lands in the meantime always wins.
 *   • Idempotent — once restored, the facility no longer matches, so startup
 *     costs one aggregate.
 *   • Every restore is logged (App Logs → baseline.haulers.restored).
 */
const DataSLF = require("../models/DataSLF");
const { writeLog } = require("./logger");

// Read across every year and facility state: a roster is a facility's, not a
// year's, and a hidden year must not hide the copy that restores it.
const ALL_RECORDS = { includeHiddenYears: true, includeNonOperationalSlf: true };

const CONTAINER_FILTER = { $or: [{ trucks: { $exists: false } }, { trucks: { $size: 0 } }] };
const EMPTY_ROSTER_FILTER = {
  $or: [{ accreditedHaulers: { $exists: false } }, { accreditedHaulers: { $size: 0 } }],
};

/** Facilities whose live containers all carry an empty roster. */
async function findFacilitiesWithEmptyContainers() {
  return DataSLF.aggregate([
    { $match: { deletedAt: null, slfGenerator: { $ne: null }, ...CONTAINER_FILTER } },
    // The roster is reduced to its size in the database — the arrays themselves
    // are the heaviest thing on the document and never cross the wire here.
    {
      $project: {
        slfGenerator: 1,
        slfName: 1,
        haulerCount: { $size: { $ifNull: ["$accreditedHaulers", []] } },
      },
    },
    {
      $group: {
        _id: "$slfGenerator",
        slfName: { $first: "$slfName" },
        containerIds: { $push: "$_id" },
        haulers: { $sum: "$haulerCount" },
      },
    },
    { $match: { haulers: 0 } },
  ]).option(ALL_RECORDS);
}

/** The newest live submission copy of the facility's roster, or null. */
async function findNewestRosterCopy(slfGenerator) {
  return DataSLF.findOne({
    deletedAt: null,
    slfGenerator,
    "trucks.0": { $exists: true },
    "accreditedHaulers.0": { $exists: true },
  })
    .setOptions(ALL_RECORDS)
    .select("accreditedHaulers idNo createdAt")
    .sort({ createdAt: -1 })
    .lean();
}

/**
 * @param {{ apply?: boolean }} [options] apply=false reports without writing.
 * @returns {Promise<Array<{ slfGenerator: string, slfName: string, haulers: number, containers: number, sourceId: string, sourceIdNo: string|null }>>}
 */
async function restoreWipedBaselineHaulers({ apply = true } = {}) {
  const facilities = await findFacilitiesWithEmptyContainers();
  const restored = [];

  for (const facility of facilities) {
    const copy = await findNewestRosterCopy(facility._id);
    if (!copy?.accreditedHaulers?.length) continue;

    let containers = facility.containerIds.length;
    if (apply) {
      const result = await DataSLF.updateMany(
        { _id: { $in: facility.containerIds }, deletedAt: null, ...CONTAINER_FILTER, ...EMPTY_ROSTER_FILTER },
        { $set: { accreditedHaulers: copy.accreditedHaulers } },
      ).setOptions(ALL_RECORDS);
      containers = result.modifiedCount ?? result.nModified ?? 0;
      if (!containers) continue;
    }

    const entry = {
      slfGenerator: String(facility._id),
      slfName: facility.slfName || "",
      haulers: copy.accreditedHaulers.length,
      containers,
      sourceId: String(copy._id),
      sourceIdNo: copy.idNo || null,
    };
    restored.push(entry);
    if (apply) {
      writeLog("warn", "baseline.haulers.restored", {
        message: `Restored ${entry.haulers} accredited hauler(s) for "${entry.slfName || entry.slfGenerator}" onto ${containers} baseline container(s) from ${entry.sourceIdNo || entry.sourceId}`,
        meta: entry,
      });
    }
  }

  return restored;
}

module.exports = {
  restoreWipedBaselineHaulers,
  CONTAINER_FILTER,
  EMPTY_ROSTER_FILTER,
};

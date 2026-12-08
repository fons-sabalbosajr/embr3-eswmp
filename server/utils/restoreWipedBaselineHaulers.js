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
 * vehicles included (its clients are handled by the second step) — is written back onto the empty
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
 *
 * Clients (second step, restoreWipedHaulerClients)
 * ------------------------------------------------
 * The roster copy the first step restored is not guaranteed to carry clients.
 * A hauler can hold them in `privateSectorClients`, in the legacy `clients`, or
 * only on each vehicle's `selectedClients`, and the portal shows the first of
 * those only. PWS got its 141 haulers back with no clients.
 *
 * So for every facility whose containers hold haulers but show NOT ONE client,
 * each hauler showing none has its `privateSectorClients` is rebuilt from:
 *   1. the union of that hauler's clients across every copy of the roster
 *      (getAuthoritativeHaulersForEntry — the same union submissions are
 *      validated against), and, for a hauler still empty,
 *   2. the clients its own trips recorded (`trucks[].selectedClients` and each
 *      vehicle's), so a client actually served is never lost.
 * A facility where any hauler still lists a client is left alone; the manual
 * script can target one facility with --slf to fill its client-less haulers
 * regardless.
 *
 * Each container is written only if it has not changed since it was read, so a
 * portal save in between wins. Logged as baseline.haulers.clients_restored.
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

// ── Step 2: clients ─────────────────────────────────────────────────────────

const { comparableText } = require("./nameMatch");

const sizeOf = (expr) => ({ $cond: [{ $isArray: expr }, { $size: expr }, 0] });
// The clients the SLF Portal DISPLAYS for a hauler — its normalizeHaulerRecord
// reads `privateSectorClients` and, only when that is absent, the legacy
// `clients`. Clients held only on vehicles, or in `clients` next to an empty
// `privateSectorClients`, are on the record but invisible, which is exactly the
// state PWS was left in — so they count as missing here, and the union below
// (which includes them) puts them where the portal looks.
const DISPLAYED_CLIENT_ROWS = {
  $cond: [
    { $isArray: "$$h.privateSectorClients" },
    { $size: "$$h.privateSectorClients" },
    { $cond: [{ $ifNull: ["$$h.privateSectorClients", false] }, 1, sizeOf("$$h.clients")] },
  ],
};

const displayedClientCount = (hauler) => {
  const psc = hauler?.privateSectorClients;
  if (Array.isArray(psc)) return psc.length;
  if (psc) return 1;
  return Array.isArray(hauler?.clients) ? hauler.clients.length : 0;
};

const clientKey = (client) =>
  comparableText(typeof client === "string" ? client : client?.clientName || client?.name);

/** Facilities whose containers hold haulers but show not a single client. */
async function findFacilitiesWithClientlessRosters({ slfGenerator = null } = {}) {
  return DataSLF.aggregate([
    {
      $match: {
        deletedAt: null,
        ...(slfGenerator ? { slfGenerator } : { slfGenerator: { $ne: null } }),
        "accreditedHaulers.0": { $exists: true },
        ...CONTAINER_FILTER,
      },
    },
    {
      $project: {
        slfGenerator: 1,
        slfName: 1,
        clientRows: { $sum: { $map: { input: "$accreditedHaulers", as: "h", in: DISPLAYED_CLIENT_ROWS } } },
      },
    },
    {
      $group: {
        _id: "$slfGenerator",
        slfName: { $first: "$slfName" },
        containerIds: { $push: "$_id" },
        clientRows: { $sum: "$clientRows" },
      },
    },
    ...(slfGenerator ? [] : [{ $match: { clientRows: 0 } }]),
  ]).option(ALL_RECORDS);
}

/** hauler key → clients its trips recorded, de-duplicated by client name. */
async function clientsFromTrips(slfGenerator) {
  const rows = await DataSLF.aggregate([
    { $match: { deletedAt: null, slfGenerator, "trucks.0": { $exists: true } } },
    { $project: { trucks: { hauler: 1, selectedClients: 1, vehicles: { selectedClients: 1 } } } },
    { $unwind: "$trucks" },
    {
      $project: {
        hauler: { $toLower: { $trim: { input: { $ifNull: ["$trucks.hauler", ""] } } } },
        haulerName: "$trucks.hauler",
        client: {
          $concatArrays: [
            { $ifNull: ["$trucks.selectedClients", []] },
            {
              $reduce: {
                input: { $ifNull: ["$trucks.vehicles", []] },
                initialValue: [],
                in: { $concatArrays: ["$$value", { $ifNull: ["$$this.selectedClients", []] }] },
              },
            },
          ],
        },
      },
    },
    { $match: { hauler: { $ne: "" } } },
    { $unwind: "$client" },
    {
      $group: {
        _id: { hauler: "$hauler", client: { $toLower: { $trim: { input: { $ifNull: ["$client.clientName", ""] } } } } },
        haulerName: { $first: "$haulerName" },
        client: { $first: "$client" },
      },
    },
    { $match: { "_id.client": { $ne: "" } } },
  ])
    .option({ ...ALL_RECORDS, allowDiskUse: true });

  const byHauler = new Map();
  rows.forEach((row) => {
    const key = comparableText(row.haulerName);
    if (!key) return;
    if (!byHauler.has(key)) byHauler.set(key, []);
    byHauler.get(key).push(row.client);
  });
  return byHauler;
}

/** Stored shape of a restored client: the baseline save's whitelist, no blanks-as-undefined. */
function toStoredClient(client, sanitizeClient) {
  const clean = sanitizeClient(client);
  if (!clean || !clean.clientName) return null;
  return Object.fromEntries(Object.entries(clean).filter(([, v]) => v !== undefined));
}

function dedupeClients(clients) {
  const seen = new Set();
  return clients.filter((client) => {
    const key = clientKey(client);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * @param {{ apply?: boolean, slfGenerator?: import("mongoose").Types.ObjectId|null }} [options]
 *   slfGenerator: fill that facility's client-less haulers even if others have clients.
 */
async function restoreWipedHaulerClients({ apply = true, slfGenerator = null } = {}) {
  const { getAuthoritativeHaulersForEntry, sanitizeClient } = require("../routes/dataSLF");
  const facilities = await findFacilitiesWithClientlessRosters({ slfGenerator });
  const restored = [];

  for (const facility of facilities) {
    // Source 1 — the union of every roster copy. Source 2 — the trips, read
    // only if source 1 leaves a hauler empty.
    // A failed union read (e.g. a timeout) still leaves the trips to read from.
    const union = await getAuthoritativeHaulersForEntry({ slfGenerator: facility._id }).catch((err) => {
      writeLog("warn", "baseline.haulers.clients_restore.union_failed", {
        message: `Could not read the roster union for ${facility.slfName || facility._id}: ${err.message}`,
        meta: { slfGenerator: String(facility._id) },
      });
      return [];
    });
    const fromCopies = new Map(
      (union || []).map((h) => [comparableText(h.haulerName), h.clients || []]),
    );
    let fromTrips = null;

    const containers = await DataSLF.find({ _id: { $in: facility.containerIds }, deletedAt: null, ...CONTAINER_FILTER })
      .setOptions(ALL_RECORDS)
      .select("accreditedHaulers updatedAt")
      .lean();

    let haulersFilled = 0;
    let clientsRestored = 0;
    let containersWritten = 0;
    for (const container of containers) {
      let changed = false;
      const roster = [];
      for (const hauler of container.accreditedHaulers || []) {
        if (displayedClientCount(hauler) > 0) {
          roster.push(hauler);
          continue;
        }
        const key = comparableText(hauler?.haulerName || hauler?.name);
        let clients = dedupeClients((fromCopies.get(key) || []).map((c) => toStoredClient(c, sanitizeClient)).filter(Boolean));
        if (!clients.length && key) {
          if (!fromTrips) fromTrips = await clientsFromTrips(facility._id);
          clients = dedupeClients((fromTrips.get(key) || []).map((c) => toStoredClient(c, sanitizeClient)).filter(Boolean));
        }
        if (!clients.length) {
          roster.push(hauler);
          continue;
        }
        roster.push({ ...hauler, privateSectorClients: clients });
        changed = true;
        haulersFilled += 1;
        clientsRestored += clients.length;
      }
      if (!changed) continue;
      if (apply) {
        const result = await DataSLF.updateOne(
          { _id: container._id, updatedAt: container.updatedAt },
          { $set: { accreditedHaulers: roster } },
        ).setOptions(ALL_RECORDS);
        if (!(result.modifiedCount ?? result.nModified)) continue;
      }
      containersWritten += 1;
    }
    if (!containersWritten) continue;

    // Counted per container above; report per facility (containers hold the same roster).
    const perContainerHaulers = Math.round(haulersFilled / containersWritten);
    const perContainerClients = Math.round(clientsRestored / containersWritten);
    const entry = {
      slfGenerator: String(facility._id),
      slfName: facility.slfName || "",
      haulers: perContainerHaulers,
      clients: perContainerClients,
      containers: containersWritten,
    };
    restored.push(entry);
    if (apply) {
      writeLog("warn", "baseline.haulers.clients_restored", {
        message: `Restored ${entry.clients} client(s) on ${entry.haulers} accredited hauler(s) for "${entry.slfName || entry.slfGenerator}" (${containersWritten} baseline container(s))`,
        meta: entry,
      });
    }
  }

  return restored;
}

module.exports = {
  restoreWipedBaselineHaulers,
  restoreWipedHaulerClients,
  CONTAINER_FILTER,
  EMPTY_ROSTER_FILTER,
};

/**
 * Repair: restore accredited-hauler rosters, and their clients, wiped from SLF
 * baseline containers.
 *
 * Both steps run automatically at server startup (server.js →
 * runStartupMaintenance). This script lets you preview them, run them again by
 * hand, or force the client step for one facility. See
 * utils/restoreWipedBaselineHaulers.js for what changes and why.
 *
 * Usage
 * -----
 *   node scripts/restoreBaselineHaulers.js                    # dry-run: list what would be restored
 *   node scripts/restoreBaselineHaulers.js --apply            # write the changes
 *   node scripts/restoreBaselineHaulers.js --slf="Prime Waste" --apply
 *       # fill the client-less haulers of the SLF whose name contains the text
 *       # (or whose SLF facility id is given), even if some haulers still have clients
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const {
  restoreWipedBaselineHaulers,
  restoreWipedHaulerClients,
} = require("../utils/restoreWipedBaselineHaulers");

const MONGODB_DNS_SERVERS = (process.env.MONGODB_DNS_SERVERS || "8.8.8.8,1.1.1.1")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const APPLY = process.argv.includes("--apply");
const SLF_ARG = (process.argv.find((a) => a.startsWith("--slf=")) || "").slice(6).trim();

// The facility id, or every SLF whose records' name contains the text.
async function resolveFacility(text) {
  const DataSLF = require("../models/DataSLF");
  const pattern = /^[0-9a-f]{24}$/i.test(text)
    ? null
    : new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const rows = await DataSLF.aggregate([
    {
      $match: pattern
        ? { deletedAt: null, slfGenerator: { $ne: null }, slfName: pattern }
        : { deletedAt: null, slfGenerator: new mongoose.Types.ObjectId(text) },
    },
    { $group: { _id: "$slfGenerator", name: { $first: "$slfName" } } },
  ]).option({ includeHiddenYears: true, includeNonOperationalSlf: true });
  return rows;
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await connectMongo(process.env.MONGODB_URI, { dnsServers: MONGODB_DNS_SERVERS });

  let slfGenerator = null;
  if (SLF_ARG) {
    const matches = await resolveFacility(SLF_ARG);
    if (matches.length !== 1) {
      console.log(
        matches.length
          ? `--slf matches ${matches.length} facilities, be more specific:\n${matches.map((f) => `  ${f._id}  ${f.name}`).join("\n")}`
          : `--slf matches no SLF facility.`,
      );
      process.exitCode = 1;
      return;
    }
    slfGenerator = matches[0]._id;
    console.log(`Facility: ${matches[0].name} (${slfGenerator})`);
  }

  const mode = APPLY ? "Restored" : "Would restore (dry-run — pass --apply to write)";
  const haulers = slfGenerator ? [] : await restoreWipedBaselineHaulers({ apply: APPLY });
  if (!slfGenerator) {
    console.log(haulers.length ? `${mode} — haulers:` : "Haulers: nothing to restore.");
    haulers.forEach((r) =>
      console.log(`  ${r.slfName || r.slfGenerator}: ${r.haulers} hauler(s) → ${r.containers} container(s), copied from ${r.sourceIdNo || r.sourceId}`),
    );
  }

  const clients = await restoreWipedHaulerClients({ apply: APPLY, slfGenerator });
  console.log(clients.length ? `${mode} — clients:` : "Clients: nothing to restore.");
  clients.forEach((r) =>
    console.log(`  ${r.slfName || r.slfGenerator}: ${r.clients} client(s) on ${r.haulers} hauler(s), ${r.containers} container(s)`),
  );
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect().catch(() => {}));

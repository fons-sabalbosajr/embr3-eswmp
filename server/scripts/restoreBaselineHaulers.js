/**
 * Repair: restore accredited-hauler rosters wiped from SLF baseline containers.
 *
 * The same repair runs automatically at server startup (server.js →
 * runStartupMaintenance). This script lets you preview it, or run it again by
 * hand. See utils/restoreWipedBaselineHaulers.js for what it changes and why.
 *
 * Usage
 * -----
 *   node scripts/restoreBaselineHaulers.js           # dry-run: list what would be restored
 *   node scripts/restoreBaselineHaulers.js --apply   # write the changes
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { restoreWipedBaselineHaulers } = require("../utils/restoreWipedBaselineHaulers");

const MONGODB_DNS_SERVERS = (process.env.MONGODB_DNS_SERVERS || "8.8.8.8,1.1.1.1")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const APPLY = process.argv.includes("--apply");

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await connectMongo(process.env.MONGODB_URI, { dnsServers: MONGODB_DNS_SERVERS });

  const rows = await restoreWipedBaselineHaulers({ apply: APPLY });
  if (!rows.length) {
    console.log("Nothing to restore — every facility with baseline containers still has its hauler roster.");
    return;
  }
  console.log(APPLY ? "Restored:" : "Would restore (dry-run — pass --apply to write):");
  rows.forEach((r) =>
    console.log(
      `  ${r.slfName || r.slfGenerator}: ${r.haulers} hauler(s) → ${r.containers} container(s), copied from ${r.sourceIdNo || r.sourceId}`,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect().catch(() => {}));

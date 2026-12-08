/**
 * Accredited haulers missing from the SLF Portal (Pampanga PWS).
 *
 * Release 1.13.0 made Baseline Data → Edit Baseline write onto every baseline
 * container the portal reads. The modal sent the whole hauler list of the admin
 * row — which can be a submission with no roster — so an edit to anything else
 * wrote `accreditedHaulers: []` over every container, and the portal showed no
 * accredited haulers.
 *
 * Pinned here:
 *   1. the admin save never writes an empty roster or empty cell entries;
 *   2. the modal sends the roster only when the admin changed it;
 *   3. the startup repair restores a wiped roster from the newest submission copy,
 *      and leaves a facility alone when any container still has haulers.
 *
 * Run: npm test  (from server/)
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const DataSLF = require("../models/DataSLF");
const { restoreWipedBaselineHaulers } = require("../utils/restoreWipedBaselineHaulers");

const root = path.join(__dirname, "..");
const dataSlf = fs.readFileSync(path.join(root, "routes", "dataSLF.js"), "utf8");
const adminSave = (() => {
  const from = dataSlf.indexOf('router.put("/baselines/:id"');
  assert.ok(from > -1, "PUT /baselines/:id not found");
  return dataSlf.slice(from, dataSlf.indexOf("router.", from + 30));
})();

test("the admin baseline save never writes an empty hauler roster", () => {
  assert.match(
    adminSave,
    /Array\.isArray\(req\.body\.accreditedHaulers\) && req\.body\.accreditedHaulers\.length > 0/,
  );
  assert.match(adminSave, /baseline\.admin-update\.array_wipe_prevented/);
  assert.doesNotMatch(
    adminSave,
    /if \(req\.body\.accreditedHaulers !== undefined\) \{\s*updateFields\.accreditedHaulers/,
    "an empty list must not reach updateFields",
  );
});

test("the admin baseline save never writes empty cell entries", () => {
  const loop = adminSave.slice(adminSave.indexOf('for (const [field, closed] of [["activeCellEntries"'));
  assert.match(loop.slice(0, 600), /if \(!rows\.length\) continue;/);
});

test("the Edit Baseline modal sends the roster only when it changed", () => {
  const modal = fs.readFileSync(
    path.join(root, "..", "front-end", "src", "pages", "admin", "BaselineData.jsx"),
    "utf8",
  );
  const save = modal.slice(modal.indexOf("const handleSave = async"));
  const payload = save.slice(save.indexOf("const payload = {"), save.indexOf("};", save.indexOf("const payload = {")));
  assert.doesNotMatch(payload, /accreditedHaulers:/, "the roster is not part of every payload");
  assert.match(save, /JSON\.stringify\(editedHaulers\) !== loadedHaulersRef\.current/);
  assert.match(modal, /loadedHaulersRef\.current = JSON\.stringify\(serializeHaulers\(haulerRows\)\)/);
});

test("the repair runs at startup", () => {
  const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
  assert.match(server, /require\("\.\/utils\/restoreWipedBaselineHaulers"\)/);
});

// ── restoreWipedBaselineHaulers, against a stubbed model ─────────────────────

function stubModel({ facilities, copies }) {
  const original = {
    aggregate: DataSLF.aggregate,
    findOne: DataSLF.findOne,
    updateMany: DataSLF.updateMany,
  };
  const writes = [];
  DataSLF.aggregate = (pipeline) => ({
    option: () => {
      // The facility filter is evaluated here, as the database would.
      const match = pipeline[pipeline.length - 1].$match;
      assert.deepEqual(match, { haulers: 0 }, "only facilities whose containers are ALL empty");
      return Promise.resolve(facilities.filter((f) => f.haulers === 0));
    },
  });
  DataSLF.findOne = (filter) => {
    assert.deepEqual(filter["trucks.0"], { $exists: true }, "the copy comes from a submission");
    const chain = {
      setOptions: () => chain,
      select: () => chain,
      sort: () => chain,
      lean: () => Promise.resolve(copies[String(filter.slfGenerator)] || null),
    };
    return chain;
  };
  DataSLF.updateMany = (filter, update) => ({
    setOptions: () => {
      writes.push({ filter, update });
      return Promise.resolve({ modifiedCount: filter._id.$in.length });
    },
  });
  return {
    writes,
    restore: () => Object.assign(DataSLF, original),
  };
}

const roster = [
  {
    haulerName: "PWS Hauler",
    vehicles: [{ plateNumber: "ABC1234", capacity: 12 }],
    privateSectorClients: [{ clientName: "Client A" }],
  },
];

test("a wiped roster is restored from the newest submission copy, vehicles and clients included", async () => {
  const stub = stubModel({
    facilities: [{ _id: "pws", slfName: "Prime Waste Solution", containerIds: ["c1", "c2"], haulers: 0 }],
    copies: { pws: { _id: "s9", idNo: "SLF-PVT-PAM-0009", accreditedHaulers: roster } },
  });
  try {
    const restored = await restoreWipedBaselineHaulers();
    assert.equal(restored.length, 1);
    assert.equal(restored[0].haulers, 1);
    assert.equal(restored[0].containers, 2);
    assert.equal(stub.writes.length, 1);
    assert.deepEqual(stub.writes[0].update, { $set: { accreditedHaulers: roster } });
    // Conditional on the roster still being empty, so a concurrent portal save wins.
    assert.ok(JSON.stringify(stub.writes[0].filter).includes('"accreditedHaulers":{"$size":0}'));
  } finally {
    stub.restore();
  }
});

test("a facility whose containers still hold haulers is left alone", async () => {
  const stub = stubModel({
    facilities: [{ _id: "ok", slfName: "Other SLF", containerIds: ["c3"], haulers: 4 }],
    copies: { ok: { _id: "s1", accreditedHaulers: roster } },
  });
  try {
    assert.deepEqual(await restoreWipedBaselineHaulers(), []);
    assert.equal(stub.writes.length, 0);
  } finally {
    stub.restore();
  }
});

test("nothing is written when no submission carries a roster, or on a dry run", async () => {
  const stub = stubModel({
    facilities: [
      { _id: "none", slfName: "No Copies", containerIds: ["c4"], haulers: 0 },
      { _id: "pws", slfName: "Prime Waste Solution", containerIds: ["c1"], haulers: 0 },
    ],
    copies: { pws: { _id: "s9", accreditedHaulers: roster } },
  });
  try {
    const preview = await restoreWipedBaselineHaulers({ apply: false });
    assert.deepEqual(preview.map((r) => r.slfName), ["Prime Waste Solution"]);
    assert.equal(stub.writes.length, 0, "a dry run writes nothing");
  } finally {
    stub.restore();
  }
});

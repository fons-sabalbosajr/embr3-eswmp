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

// ── restoreWipedHaulerClients ────────────────────────────────────────────────
//
// PWS got its 141 haulers back with no clients: the restored copy kept them only
// in places the portal does not read. The client step refills each client-less
// hauler from the union of every roster copy, then from the trips.

const { restoreWipedHaulerClients } = require("../utils/restoreWipedBaselineHaulers");
const dataSlfRoutes = require("../routes/dataSLF");

function stubClientModel({ facilities, union, trips = [], containers }) {
  const original = {
    aggregate: DataSLF.aggregate,
    find: DataSLF.find,
    updateOne: DataSLF.updateOne,
    union: dataSlfRoutes.getAuthoritativeHaulersForEntry,
  };
  const writes = [];
  let tripReads = 0;
  DataSLF.aggregate = (pipeline) => ({
    option: () => {
      const first = pipeline[0].$match;
      if (first["trucks.0"]) {
        tripReads += 1;
        return Promise.resolve(trips);
      }
      const gated = pipeline.some((stage) => stage.$match && "clientRows" in stage.$match);
      return Promise.resolve(gated ? facilities.filter((f) => f.clientRows === 0) : facilities);
    },
  });
  DataSLF.find = () => {
    const chain = { setOptions: () => chain, select: () => chain, lean: () => Promise.resolve(containers) };
    return chain;
  };
  DataSLF.updateOne = (filter, update) => ({
    setOptions: () => {
      writes.push({ filter, update });
      return Promise.resolve({ modifiedCount: 1 });
    },
  });
  dataSlfRoutes.getAuthoritativeHaulersForEntry = async () => union;
  return {
    writes,
    tripReads: () => tripReads,
    restore: () => {
      Object.assign(DataSLF, { aggregate: original.aggregate, find: original.find, updateOne: original.updateOne });
      dataSlfRoutes.getAuthoritativeHaulersForEntry = original.union;
    },
  };
}

const stamp = new Date("2026-12-08T00:00:00Z");

test("client-less haulers get their clients back from the roster copies, into privateSectorClients", async () => {
  const stub = stubClientModel({
    facilities: [{ _id: "pws", slfName: "Prime Waste Solution", containerIds: ["c1"], clientRows: 0 }],
    union: [
      // Held on a vehicle's selectedClients in one copy and as a bare string in another.
      { haulerName: "PWS Hauler", clients: [{ clientName: "Client A", clientType: "Private" }, "Client B", "client a"] },
    ],
    containers: [
      { _id: "c1", updatedAt: stamp, accreditedHaulers: [{ haulerName: "PWS  hauler", vehicles: [{ plateNumber: "ABC1234" }], privateSectorClients: [] }] },
    ],
  });
  try {
    const restored = await restoreWipedHaulerClients();
    assert.deepEqual(restored.map((r) => [r.slfName, r.haulers, r.clients]), [["Prime Waste Solution", 1, 2]]);
    assert.equal(stub.writes.length, 1);
    // Written only if the container is unchanged since it was read.
    assert.deepEqual(stub.writes[0].filter, { _id: "c1", updatedAt: stamp });
    const [hauler] = stub.writes[0].update.$set.accreditedHaulers;
    assert.deepEqual(hauler.privateSectorClients.map((c) => c.clientName), ["Client A", "Client B"]);
    assert.equal(hauler.privateSectorClients[0].clientType, "Private");
    assert.ok(!("clientType" in hauler.privateSectorClients[1]), "an unknown type stays unset, never undefined");
    assert.deepEqual(hauler.vehicles, [{ plateNumber: "ABC1234" }], "the rest of the hauler is untouched");
    assert.equal(stub.tripReads(), 0, "the trips are read only when the copies leave a hauler empty");
  } finally {
    stub.restore();
  }
});

test("a hauler no copy lists clients for is filled from the clients its trips recorded", async () => {
  const stub = stubClientModel({
    facilities: [{ _id: "pws", slfName: "Prime Waste Solution", containerIds: ["c1"], clientRows: 0 }],
    union: [{ haulerName: "PWS Hauler", clients: [] }],
    trips: [{ haulerName: "PWS Hauler", client: { clientName: "Served Client", clientType: "LGU" } }],
    containers: [{ _id: "c1", updatedAt: stamp, accreditedHaulers: [{ haulerName: "PWS Hauler" }] }],
  });
  try {
    const restored = await restoreWipedHaulerClients();
    assert.equal(restored[0].clients, 1);
    assert.deepEqual(
      stub.writes[0].update.$set.accreditedHaulers[0].privateSectorClients.map((c) => c.clientName),
      ["Served Client"],
    );
  } finally {
    stub.restore();
  }
});

test("a facility where any hauler still has clients is left alone, unless targeted", async () => {
  const containers = [
    {
      _id: "c1",
      updatedAt: stamp,
      accreditedHaulers: [
        { haulerName: "Kept", privateSectorClients: [{ clientName: "Mine" }] },
        { haulerName: "Empty", privateSectorClients: [] },
      ],
    },
  ];
  const facilities = [{ _id: "x", slfName: "Other SLF", containerIds: ["c1"], clientRows: 1 }];
  const union = [
    { haulerName: "Kept", clients: [{ clientName: "Old client the operator removed" }] },
    { haulerName: "Empty", clients: [{ clientName: "Client Z" }] },
  ];

  let stub = stubClientModel({ facilities, union, containers });
  try {
    assert.deepEqual(await restoreWipedHaulerClients(), []);
    assert.equal(stub.writes.length, 0);
  } finally {
    stub.restore();
  }

  stub = stubClientModel({ facilities, union, containers });
  try {
    const restored = await restoreWipedHaulerClients({ slfGenerator: "x" });
    assert.equal(restored[0].haulers, 1);
    const [kept, filled] = stub.writes[0].update.$set.accreditedHaulers;
    assert.deepEqual(kept.privateSectorClients, [{ clientName: "Mine" }], "a hauler with clients is never changed");
    assert.deepEqual(filled.privateSectorClients.map((c) => c.clientName), ["Client Z"]);
  } finally {
    stub.restore();
  }
});

test("a dry run reports without writing", async () => {
  const stub = stubClientModel({
    facilities: [{ _id: "pws", slfName: "Prime Waste Solution", containerIds: ["c1"], clientRows: 0 }],
    union: [{ haulerName: "PWS Hauler", clients: ["Client A"] }],
    containers: [{ _id: "c1", updatedAt: stamp, accreditedHaulers: [{ haulerName: "PWS Hauler" }] }],
  });
  try {
    const preview = await restoreWipedHaulerClients({ apply: false });
    assert.equal(preview.length, 1);
    assert.equal(stub.writes.length, 0);
  } finally {
    stub.restore();
  }
});

test("the client step runs at startup, after the roster restore", () => {
  const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const roster = server.indexOf("restoreWipedBaselineHaulers()");
  const clients = server.indexOf("restoreWipedHaulerClients()");
  assert.ok(roster > -1 && clients > roster);
});

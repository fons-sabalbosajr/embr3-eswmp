/**
 * "Server error" on submit (PWS, after its roster and clients were restored).
 *
 * A submission carries a SNAPSHOT of the hauler roster plus each truck's
 * selected clients, and both reached `new DataSLF()` exactly as the browser sent
 * them. The schema types a hauler's legacy `clients`, every vehicle's
 * `selectedClients` and every truck's `selectedClients` as client SUBDOCUMENTS,
 * so one client held as a bare name — or one capacity sent as text — made
 * Mongoose refuse the whole document. The route answered that as a 500 "Server
 * error" with no reason the operator could act on.
 *
 * Pinned here:
 *   1. the payload is normalized into a shape the schema always accepts;
 *   2. nothing is lost doing it (legacy `clients` become privateSectorClients);
 *   3. a schema refusal that still happens is a 400 naming the field, and any
 *      other failure carries its reason in `message`.
 *
 * Run: npm test  (from server/)
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const DataSLF = require("../models/DataSLF");
const { sanitizeSubmissionEntry, isSchemaRefusal, describeSchemaRefusal } = require("../routes/dataSLF");

const base = {
  slfName: "Prime Waste Solution SLF",
  lguCompanyName: "Prime Waste Solution",
  companyType: "Private",
  dateOfDisposal: "2026-12-10",
  baselineUnit: "m³",
};

// What the portal can send after the restore: a legacy `clients` list holding a
// bare name, vehicle clients as names, a capacity typed as text, a nameless
// placeholder client, and the EMB-verified marker the read adds.
const payload = () => ({
  ...base,
  trucks: [
    {
      disposalTicketNo: "T-1",
      hauler: "PWS Hauler",
      plateNumber: "ABC1234",
      truckCapacity: 10,
      truckCapacityUnit: "m³",
      actualVolume: 8,
      actualVolumeUnit: "m³",
      wasteType: "Residual",
      cellIndex: 0,
      selectedClients: ["Client A", { clientName: "Client B", clientType: "lgu", embVerified: { at: new Date() }, key: 2 }],
      vehicles: [{ plateNumber: "ABC1234", actualVolume: 8, selectedClients: ["Client A"] }],
    },
  ],
  accreditedHaulers: [
    {
      haulerName: "PWS Hauler",
      clients: ["Client A", { clientName: "Client B", clientType: "LGU" }],
      privateSectorClients: [],
      vehicles: [{ plateNumber: "ABC1234", capacity: "12", capacityUnit: "m3", selectedClients: ["Client A", { clientName: "" }] }],
    },
    null,
    { haulerName: "" },
  ],
});

const quiet = (fn) => {
  const warn = process.emitWarning;
  process.emitWarning = () => {};
  try {
    return fn();
  } finally {
    process.emitWarning = warn;
  }
};

test("REGRESSION — the raw payload is refused by the schema (the 500)", () => {
  const error = quiet(() => new DataSLF(payload()).validateSync());
  assert.ok(error, "the unsanitized payload must reproduce the refusal");
  assert.ok(isSchemaRefusal(error));
});

test("the sanitized payload is accepted by the schema", () => {
  const errors = [];
  const cleaned = sanitizeSubmissionEntry(payload(), errors);
  assert.deepEqual(errors, []);
  const error = quiet(() => new DataSLF(cleaned).validateSync());
  assert.equal(error, undefined, error && describeSchemaRefusal(error));
});

test("nothing is lost: legacy clients move to privateSectorClients, names become client objects", () => {
  const cleaned = sanitizeSubmissionEntry(payload(), []);
  assert.equal(cleaned.accreditedHaulers.length, 1, "blank and nameless haulers are dropped");
  const [hauler] = cleaned.accreditedHaulers;
  assert.deepEqual(hauler.privateSectorClients.map((c) => c.clientName), ["Client A", "Client B"]);
  assert.equal(hauler.privateSectorClients[1].clientType, "LGU");
  assert.equal(hauler.vehicles[0].capacity, 12);
  assert.equal(hauler.vehicles[0].capacityUnit, "m³");

  const [truck] = cleaned.trucks;
  assert.deepEqual(truck.selectedClients.map((c) => c.clientName), ["Client A", "Client B"]);
  assert.equal(truck.selectedClients[1].clientType, "LGU");
  assert.deepEqual(truck.vehicles[0].selectedClients.map((c) => c.clientName), ["Client A"]);
});

test("a schema refusal is described field by field", () => {
  const error = quiet(() => new DataSLF(payload()).validateSync());
  const message = describeSchemaRefusal(error);
  assert.match(message, /^Some of the submitted data could not be saved — /);
  assert.match(message, /clients|selectedClients|capacity/);
});

test("the submit and resubmit routes answer a schema refusal as 400, other failures with their reason", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "routes", "dataSLF.js"), "utf8");
  const post = source.slice(source.indexOf('router.post("/", optionalAuth'), source.indexOf('router.put("/:id", optionalAuth'));
  const put = source.slice(source.indexOf('router.put("/:id", optionalAuth'), source.indexOf("function httpError("));
  for (const [name, block] of [["POST /", post], ["PUT /:id", put]]) {
    assert.match(block, /if \(isSchemaRefusal\(error\)\) \{\s*return res\.status\(400\)/, `${name}: schema refusal → 400`);
    assert.doesNotMatch(block, /message: "Server error"/, `${name}: no bare "Server error"`);
  }
});

// PWS resubmit, 2026-12-11: "capacityUnit: `TONS` is not a valid enum value"
// (four times, one per hauler). The roster cleanup used the loose normalizer,
// which only rewrites "m3", so an upper-case unit from Excel or the cell
// organizer reached the schema as-is.
test("REGRESSION — upper-case or loose units in the roster and trucks are saved as enum values", () => {
  const entry = payload();
  entry.baselineUnit = "TONS";
  entry.accreditedHaulers[0].capacityUnit = "TONS";
  entry.accreditedHaulers[0].vehicles[0].capacityUnit = "TONS";
  entry.accreditedHaulers.push({ haulerName: "Second", privateSectorClients: [{ clientName: "C" }], vehicles: [{ plateNumber: "X1", capacityUnit: "Tons" }, { plateNumber: "X2", capacityUnit: "M3" }] });
  entry.accreditedHaulers.push({ haulerName: "Legacy", capacityUnit: "cu. m", privateSectorClients: [{ clientName: "D" }] });
  entry.trucks[0].truckCapacityUnit = "TONS";
  entry.trucks[0].vehicles[0].capacityUnit = "TONS";

  const raw = quiet(() => new DataSLF(sanitizeSubmissionEntry(payload(), [])).validateSync());
  assert.equal(raw, undefined, "control: the base payload is accepted");

  const cleaned = sanitizeSubmissionEntry(entry, []);
  const error = quiet(() => new DataSLF(cleaned).validateSync());
  assert.equal(error, undefined, error && describeSchemaRefusal(error));
  const units = cleaned.accreditedHaulers.flatMap((h) => [h.capacityUnit, ...h.vehicles.map((v) => v.capacityUnit)]);
  for (const u of units) assert.ok(["tons", "m³"].includes(u), `unit ${u}`);
  assert.equal(cleaned.accreditedHaulers[0].vehicles[0].capacityUnit, "tons");
  assert.equal(cleaned.accreditedHaulers[1].vehicles[1].capacityUnit, "m³");
  assert.equal(cleaned.trucks[0].vehicles[0].capacityUnit, "tons");
});

test("the cell organizers store only enum units (they write with $set, past the schema)", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "routes", "dataSLF.js"), "utf8");
  assert.doesNotMatch(source, /String\((?:u|capacityUnit)\)\.trim\(\)\.replace\("m3", "m³"\)/, "no loose unit write left");
  assert.match(source, /const normCapUnit = \(u\) => \(u && String\(u\)\.trim\(\) \? normalizeVolumeUnit\(/);
});

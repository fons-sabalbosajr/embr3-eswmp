/**
 * Copied into embr3-eswmp by integrations/vera-plugin/install.mjs (VERA repo). Edit it there.
 *
 * The central VERA's plugin route (routes/veraPluginRoutes.js, from the VERA repo's
 * integrations/vera-plugin/systems/eswmp).
 *
 * GET /api/vera-plugin/token tells VERA who the signed-in ESWMP user is. VERA decides what
 * that user may be told from the ROLE in the token, so the mapping is what matters here:
 *   - ESWMP "admin" must reach VERA as "administrator". A bare "admin" is one of VERA's own
 *     platform roles there and opens every library page, developer-only ones included.
 *   - accounts ESWMP itself would not let in (pending, rejected, unapproved) get no token.
 *   - demo accounts are "demo"; a portal user withdrawn from VERA is refused.
 * Runs a real Express app on a free port with stubbed account models (no database).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test-jwt-secret";
process.env.VERA_SIGNING_SECRET = "test-vera-signing-secret";

// ── Stub the account models the route loads (lazily) ──────────────────────────
const ids = { admin: "64b000000000000000000001", dev: "64b000000000000000000002", staff: "64b000000000000000000003", unapproved: "64b000000000000000000004", demoAdmin: "64b000000000000000000005", portal: "64b000000000000000000011", pending: "64b000000000000000000012", withdrawn: "64b000000000000000000013", demoPortal: "64b000000000000000000014" };
const users = {
  [ids.admin]: { _id: ids.admin, firstName: "Ana", lastName: "Admin", email: "ana@emb.gov.ph", role: "admin", isApproved: true },
  [ids.dev]: { _id: ids.dev, firstName: "Dev", lastName: "One", email: "dev@emb.gov.ph", role: "developer", isApproved: false, isDemo: true },
  [ids.staff]: { _id: ids.staff, firstName: "Sam", lastName: "Staff", email: "sam@emb.gov.ph", role: "user", isApproved: true },
  [ids.unapproved]: { _id: ids.unapproved, firstName: "New", lastName: "Hire", email: "new@emb.gov.ph", role: "admin", isApproved: false },
  [ids.demoAdmin]: { _id: ids.demoAdmin, firstName: "Demo", lastName: "Admin", email: "demo@emb.gov.ph", role: "admin", isApproved: true, isDemo: true },
};
const portalUsers = {
  [ids.portal]: { _id: ids.portal, firstName: "Charina", lastName: "M", email: "op@lgu.gov.ph", status: "approved", portalAccess: {} },
  [ids.pending]: { _id: ids.pending, firstName: "Pen", lastName: "Ding", email: "pending@lgu.gov.ph", status: "pending", portalAccess: {} },
  [ids.withdrawn]: { _id: ids.withdrawn, firstName: "No", lastName: "Vera", email: "novera@lgu.gov.ph", status: "approved", portalAccess: { canViewVera: false } },
  [ids.demoPortal]: { _id: ids.demoPortal, firstName: "Demo", lastName: "Op", email: "demo-op@lgu.gov.ph", status: "approved", isDemo: true, portalAccess: {} },
};
const fakeModel = (rows) => ({
  findById: (id) => ({ select: () => ({ lean: async () => rows[String(id)] || null }) }),
  findOne: () => ({ select: () => ({ lean: async () => ({ veraOnAdminLogin: false, veraOnPortalLogin: true }) }) }),
});
const stub = (rel, exportsValue) => {
  const file = require.resolve(path.join(__dirname, "..", rel));
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exportsValue };
};
stub("models/User", fakeModel(users));
stub("models/UserPortal", fakeModel(portalUsers));
stub("models/AppSettings", fakeModel({}));

const router = require("../routes/veraPluginRoutes");

let base;
let server;
test.before(async () => {
  const app = express();
  app.use("/api/vera-plugin", router);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/vera-plugin`;
});
test.after(() => server?.close());

const bearer = (payload) => ({ Authorization: `Bearer ${jwt.sign(payload, process.env.JWT_SECRET)}` });
const getToken = async (payload) => {
  const res = await fetch(`${base}/token`, { headers: payload ? bearer(payload) : {} });
  return { status: res.status, body: await res.json() };
};
/** Verify VERA's HS256 token the way VERA does, and return its payload. */
function verifyVera(token) {
  const [h, p, s] = token.split(".");
  const expected = crypto.createHmac("sha256", process.env.VERA_SIGNING_SECRET).update(`${h}.${p}`).digest("base64url");
  assert.equal(s, expected, "signed with VERA_SIGNING_SECRET");
  return JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
}

test("no sign-in, no token", async () => {
  const { status } = await getToken(null);
  assert.equal(status, 401);
});

test('an ESWMP admin reaches VERA as "administrator", never the platform role "admin"', async () => {
  const { status, body } = await getToken({ id: ids.admin, role: "admin" });
  assert.equal(status, 200);
  const claims = verifyVera(body.token);
  assert.equal(claims.role, "administrator");
  assert.equal(claims.iss, "eswmp");
  assert.equal(claims.aud, "vera");
  assert.equal(claims.sub, ids.admin);
  assert.equal(claims.name, "Ana Admin");
  assert.ok(claims.exp - claims.iat <= 900, "VERA refuses tokens older than 15 minutes");
});

test("a developer stays a developer, even unapproved or flagged demo (as at ESWMP's own login)", async () => {
  const { body } = await getToken({ id: ids.dev, role: "developer" });
  assert.equal(verifyVera(body.token).role, "developer");
});

test('permission-scoped "user" staff reach VERA as "staff" (an EMB employee role there)', async () => {
  const { body } = await getToken({ id: ids.staff, role: "user" });
  assert.equal(verifyVera(body.token).role, "staff");
});

test("an unapproved admin-app account gets no token", async () => {
  const { status } = await getToken({ id: ids.unapproved, role: "admin" });
  assert.equal(status, 401);
});

test('demo accounts are "demo" (in none of VERA\'s role lists)', async () => {
  assert.equal(verifyVera((await getToken({ id: ids.demoAdmin, role: "admin" })).body.token).role, "demo");
  assert.equal(verifyVera((await getToken({ id: ids.demoPortal, role: "portal_user" })).body.token).role, "demo");
});

test('an approved SLF Portal user is "portal_user": library answers, not ESWMP data', async () => {
  const { status, body } = await getToken({ id: ids.portal, role: "portal_user" });
  assert.equal(status, 200);
  const claims = verifyVera(body.token);
  assert.equal(claims.role, "portal_user");
  assert.equal(claims.email, "op@lgu.gov.ph");
});

test("a pending portal account gets no token", async () => {
  const { status } = await getToken({ id: ids.pending, role: "portal_user" });
  assert.equal(status, 401);
});

test("a portal user VERA was withdrawn from (can_view_vera_responses off) is refused", async () => {
  const { status, body } = await getToken({ id: ids.withdrawn, role: "portal_user" });
  assert.equal(status, 403);
  assert.equal(body.code, "PORTAL_RULE_DENIED");
});

test("a Planning Unit session is named by its username, with no account record", async () => {
  const { body } = await getToken({ id: "planning-unit", role: "planning_unit", username: "pu-bataan" });
  const claims = verifyVera(body.token);
  assert.equal(claims.role, "planning_unit");
  assert.equal(claims.sub, "planning-unit:pu-bataan");
});

test("an unknown role gets no token", async () => {
  const { status } = await getToken({ id: ids.admin, role: "something_else" });
  assert.equal(status, 401);
});

test("without VERA_SIGNING_SECRET the route says VERA isn't set up (503), not a server error", async () => {
  const saved = process.env.VERA_SIGNING_SECRET;
  delete process.env.VERA_SIGNING_SECRET;
  try {
    const { status } = await getToken({ id: ids.admin, role: "admin" });
    assert.equal(status, 503);
  } finally {
    process.env.VERA_SIGNING_SECRET = saved;
  }
});

test("the sign-in pages' switches are public booleans and nothing else", async () => {
  const res = await fetch(`${base}/public-config`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { adminLogin: false, portalLogin: true });
});

test("health shows only { status: ok } to anyone but VERA", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok" });
});

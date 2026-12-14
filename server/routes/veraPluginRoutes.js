/*!
 * ESWMP ↔ VERA plugin route · plugin v1.4.0
 * Copied into embr3-eswmp by integrations/vera-plugin/install.mjs (VERA repo). Edit it there.
 *
 * GET /api/vera-plugin/token  → { token, expiresIn }   (signed in: an admin-app or an SLF Portal account)
 *   Tells the central VERA (embr3-onlinesystems.cloud) who the signed-in ESWMP user is, so VERA answers
 *   at the right level. Same sign-in rules as ESWMP's own login routes.
 * GET /api/vera-plugin/health → VERA's health JSON (System Monitoring): traffic, errors, CPU, memory,
 *   disk, database ping, busiest endpoints. Numbers only for VERA (its health checks are signed with
 *   VERA_SIGNING_SECRET); anyone else gets { status: "ok" }. Needs, in server.js before the routes:
 *     const veraHealth = require("./vera-plugin/veraHealth.cjs");
 *     app.use(veraHealth.veraHealthCollector());
 * GET /api/vera-plugin/public-config → { adminLogin, portalLogin }: whether VERA shows on each side's
 *   sign-in pages (ESWMP's switches in Developer Settings → Automation Agent, "VERA on the sign-in pages").
 *
 * Mounted in server.js:
 *   app.use("/api/vera-plugin", require("./routes/veraPluginRoutes"));
 * Needs VERA_SIGNING_SECRET in server/.env (VERA → VERA Chat Gateway → ESWMP → Issue key).
 */
const fs = require("fs");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const { veraTokenHandler } = require("../vera-plugin/veraToken.cjs");
const { veraHealthHandler } = require("../vera-plugin/veraHealth.cjs");
const { requireAnyAuth } = require("../middleware/auth");
const { requirePortalRule } = require("../utils/portalPolicy");

const router = express.Router();

// ESWMP's version as VERA shows it (pm2 starts node directly, so npm_package_version isn't set).
const serverVersion = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;
  } catch {
    return undefined;
  }
})();

router.get(
  "/health",
  veraHealthHandler({
    system: "eswmp",
    version: serverVersion,
    db: async () => {
      if (mongoose.connection.readyState !== 1) return { ok: false };
      await mongoose.connection.db.admin().ping();
      return true;
    },
  }),
);

// Whether VERA shows on the sign-in pages. Two booleans, no account data: these pages have no sign-in.
router.get("/public-config", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const AppSettings = require("../models/AppSettings");
    const s = await AppSettings.findOne().select("veraOnAdminLogin veraOnPortalLogin").lean();
    res.json({ adminLogin: s?.veraOnAdminLogin !== false, portalLogin: s?.veraOnPortalLogin !== false });
  } catch {
    res.json({ adminLogin: true, portalLogin: true });
  }
});

const fullName = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(" ").trim();

/**
 * The role VERA sees. VERA decides what a user may be told from it (VERA → Account User Management →
 * role lists); the defaults there already cover these names:
 *   developer      → sensitive-data role: record-level answers (masked), every library page
 *   administrator  → employee role: counts and totals; administrator guides. (ESWMP's "admin" is sent as
 *                    "administrator": VERA reads a bare "admin" as one of its own platform admins.)
 *   staff          → employee role: counts and totals; administrator guides (ESWMP's permission-scoped
 *                    "user" accounts, VERA 2026-12-14+)
 *   portal_user    → no list: library answers only (SLF operators are not EMB employees)
 *   planning_unit  → no list: library answers only (view-only Planning Unit sessions)
 *   demo           → no list (demo accounts)
 */
async function eswmpUser(req) {
  const t = req.user || {};
  const role = String(t.role || "");

  // Planning Unit: a view-only session with no account record of its own.
  if (role === "planning_unit") {
    const username = String(t.username || "").trim();
    if (!username) return null;
    return { sub: `planning-unit:${username}`, name: username, email: "", role: "planning_unit" };
  }

  // SLF Portal account: same rules as POST /api/portal-auth/login (approved, not pending or rejected).
  if (role === "portal_user") {
    if (!mongoose.isValidObjectId(t.id)) return null;
    const UserPortal = require("../models/UserPortal");
    const u = await UserPortal.findById(t.id).select("firstName lastName email status isDemo").lean();
    if (!u || u.status === "pending" || u.status === "rejected") return null;
    return {
      sub: String(u._id),
      name: fullName(u) || u.email || "",
      email: u.email || "",
      role: u.isDemo ? "demo" : "portal_user",
    };
  }

  // Admin-app account (developer, admin, user): same rule as POST /api/auth/login (approved, or a
  // developer). A developer inspecting a portal account (Developer Portal Mode) is still the developer.
  if (["developer", "admin", "user"].includes(role)) {
    if (!mongoose.isValidObjectId(t.id)) return null;
    const User = require("../models/User");
    const u = await User.findById(t.id).select("firstName lastName username email role isApproved isDemo").lean();
    if (!u) return null;
    const dev = u.role === "developer";
    if (!dev && !u.isApproved) return null;
    const veraRole = dev ? "developer" : u.isDemo ? "demo" : u.role === "admin" ? "administrator" : "staff";
    return { sub: String(u._id), name: fullName(u) || u.username || u.email || "", email: u.email || "", role: veraRole };
  }
  return null;
}

// can_view_vera_responses is the portal rule that withdraws VERA from an account (Developer Settings →
// Portal User Rules); it only constrains portal users. Refused here, VERA answers them as a guest at most,
// and ESWMP's front end doesn't show VERA to them at all.
router.get(
  "/token",
  requireAnyAuth,
  requirePortalRule("can_view_vera_responses"),
  veraTokenHandler({ system: "eswmp", user: eswmpUser }),
);

module.exports = router;
module.exports.eswmpUser = eswmpUser;

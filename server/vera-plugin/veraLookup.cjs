/*!
 * VERA plugin, lookup part · v1.0.0
 * Copy this file unchanged from the VERA repo (integrations/vera-plugin/server/). Don't edit it in the
 * system: the system's own lookups go where you mount it (see README.md, "Lookups").
 *
 * Lets VERA ask the system for a few named, read-only figures that need the system's own rules (an
 * attendance summary worked out by its payroll engine, an employee's leave credits), on behalf of the
 * signed-in user who asked VERA, and only as far as that user may see them in the system itself.
 *
 *   // ES modules (CommonJS: const { veraLookupHandler } = require("./vera-plugin/veraLookup.cjs");)
 *   import veraLookup from "./vera-plugin/veraLookup.cjs";
 *   router.post("/lookup", veraLookup.veraLookupHandler({
 *     system: "dtrms",                                   // the system's id in VERA
 *     user: (sub) => loadActiveUser(sub),                // the account VERA's sign-in token named, or null
 *     lookups: {
 *       "attendance-summary": {
 *         level: "counts",                               // "counts" (numbers only) or "records" (named people)
 *         allow: (user) => user.canViewDTR,              // the system's own permission check
 *         run: async (args, { user, level }) => ({ … }), // read-only; return plain JSON
 *       },
 *     },
 *   }));
 *
 * Both sides must allow a lookup:
 *   - VERA sends the level the user's VERA clearance allows ("counts" for EMB employees, "records" for
 *     sensitive-data users), and the system refuses a lookup that needs more;
 *   - the system checks its own permission for that user (allow), so VERA never shows more than the
 *     system's own screens would.
 *
 * The request (POST, JSON): { "q": "<base64url of the JSON payload>" } with the header
 *   X-VERA-Lookup-Sig: t=<unix seconds>,v1=<hex HMAC-SHA256(VERA_SIGNING_SECRET, "vera-lookup.<system>.<t>.<q>")>
 * Payload: { v: 1, lookup, args, user: "<the token's sub>", level: "counts" | "records", nonce }.
 * A signature is valid for 60 seconds and each nonce is accepted once. Anyone else gets 401.
 * Replies: { ok: true, data } · { ok: false, error } with 4xx. Arguments and results are never logged.
 * No dependencies.
 */
"use strict";

const crypto = require("crypto");

const VERSION = "1.0.0";
const MAX_SKEW = 60; // seconds
const RUN_TIMEOUT = 20000;
const LEVELS = ["counts", "records"];
const seen = new Map(); // nonce -> expiry (ms)

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/** VERA's signature over the encoded payload: "t=<unix s>,v1=<hex HMAC-SHA256(secret, 'vera-lookup.<system>.<t>.<q>')>". */
function signedByVera(header, secret, system, q) {
  if (!header || !secret || !system || !q) return false;
  const parts = Object.fromEntries(String(header).split(",").map((p) => p.trim().split("=")).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > MAX_SKEW) return false;
  const want = crypto.createHmac("sha256", secret).update(`vera-lookup.${system}.${t}.${q}`).digest("hex");
  return safeEqual(parts.v1, want);
}

/** Each nonce once, for as long as a signature can be valid (with room for clock skew). */
function freshNonce(nonce) {
  const now = Date.now();
  for (const [k, exp] of seen) if (exp < now) seen.delete(k);
  if (typeof nonce !== "string" || nonce.length < 16 || nonce.length > 64 || seen.has(nonce)) return false;
  if (seen.size > 10000) return false; // flooded: refuse rather than grow without bound
  seen.set(nonce, now + 2 * MAX_SKEW * 1000 + 5000);
  return true;
}

/** The body's q, whether or not the app already parsed JSON bodies (express.json). */
function readQ(req) {
  if (req.body && typeof req.body === "object" && typeof req.body.q === "string") return Promise.resolve(req.body.q);
  // Already read by a body parser (no q in it), or nothing left to read.
  if (req._body || req.readableEnded) return Promise.resolve("");
  return new Promise((resolve) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 16384) { raw = ""; req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(String(JSON.parse(raw).q || "")); } catch { resolve(""); }
    });
    req.on("error", () => resolve(""));
  });
}

const withTimeout = (p, ms) =>
  Promise.race([Promise.resolve(p), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms).unref?.())]);

/** A message a lookup may show VERA (anything else is reported as "lookup failed"). */
class LookupError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.expose = true;
    this.status = status;
  }
}

/**
 * Route handler for VERA's lookups.
 * { system: VERA's id for the system, signingSecret? = process.env.VERA_SIGNING_SECRET,
 *   user: async (sub) => account | null, lookups: { [name]: { level, allow(user), run(args, { user, level }) } } }
 */
function veraLookupHandler(opts = {}) {
  const lookups = opts.lookups || {};
  return async function veraLookup(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const send = (status, body) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const secret = opts.signingSecret != null ? opts.signingSecret : process.env.VERA_SIGNING_SECRET;
    const q = await readQ(req);
    if (!q || q.length > 8192 || !signedByVera(req.headers["x-vera-lookup-sig"], secret, opts.system, q)) return send(401, { ok: false, error: "not signed by VERA" });
    let p;
    try {
      p = JSON.parse(Buffer.from(q, "base64url").toString("utf8"));
    } catch {
      return send(400, { ok: false, error: "bad request" });
    }
    if (!p || p.v !== 1 || !freshNonce(p.nonce)) return send(401, { ok: false, error: "not signed by VERA" });

    const def = Object.prototype.hasOwnProperty.call(lookups, p.lookup) ? lookups[p.lookup] : null;
    if (!def || typeof def.run !== "function") return send(404, { ok: false, error: "unknown lookup" });
    const need = LEVELS.indexOf(def.level || "records");
    const have = LEVELS.indexOf(p.level);
    if (have < 0 || have < need) return send(403, { ok: false, error: "level", need: def.level || "records" });

    let user = null;
    try {
      user = typeof opts.user === "function" && p.user ? await opts.user(String(p.user)) : null;
    } catch {
      user = null;
    }
    if (!user) return send(403, { ok: false, error: "user" });
    if (typeof def.allow === "function" && !def.allow(user)) return send(403, { ok: false, error: "permission" });

    try {
      const data = await withTimeout(def.run(p.args && typeof p.args === "object" ? p.args : {}, { user, level: p.level }), RUN_TIMEOUT);
      return send(200, { ok: true, data: data == null ? null : data });
    } catch (err) {
      if (err && err.expose) return send(err.status || 400, { ok: false, error: String(err.message).slice(0, 300) });
      console.error(`[vera-lookup] ${String(p.lookup).slice(0, 40)} failed:`, err && err.message);
      return send(500, { ok: false, error: "lookup failed" });
    }
  };
}

module.exports = { veraLookupHandler, LookupError, VERSION };

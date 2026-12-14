/*!
 * VERA plugin, server part · v1.0.0
 * Copy this file unchanged from the VERA repo (integrations/vera-plugin/server/). Don't edit it in the
 * system: the system-specific lines go where you mount it (see README.md).
 *
 * It signs a short-lived token that tells VERA who the signed-in user is ("Signed" mode in VERA →
 * VERA Chat Gateway). The browser part asks for it through a route you add, for example:
 *
 *   // CommonJS
 *   const { veraTokenHandler } = require("./vera-plugin/veraToken.cjs");
 *   // ES modules
 *   import veraPlugin from "./vera-plugin/veraToken.cjs";
 *   const { veraTokenHandler } = veraPlugin;
 *
 *   app.get("/api/vera-plugin/token", requireAuth, veraTokenHandler({
 *     system: "dtrms",
 *     user: (req) => ({ sub: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role }),
 *   }));
 *
 * Needs VERA_SIGNING_SECRET in the system server's .env (VERA → VERA Chat Gateway → Issue key; the
 * signing secret is shown once). No dependencies: HS256 with Node's crypto.
 */
"use strict";

const crypto = require("crypto");

const VERSION = "1.0.0";
const MAX_TTL = 900; // VERA refuses user tokens older than 15 minutes

const b64url = (input) =>
  Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

/**
 * Sign a VERA user token.
 * { system, sub, name?, email?, role?, ttlSeconds? = 600, secret? = process.env.VERA_SIGNING_SECRET }
 */
function signVeraToken({ system, sub, name = "", email = "", role = "", ttlSeconds = 600, secret = process.env.VERA_SIGNING_SECRET }) {
  if (!secret) throw new Error("VERA_SIGNING_SECRET is not set");
  if (!system) throw new Error("system is required");
  if (sub == null || sub === "") throw new Error("sub (the user's id) is required");
  const now = Math.floor(Date.now() / 1000);
  const ttl = Math.max(60, Math.min(Number(ttlSeconds) || 600, MAX_TTL));
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: clip(sub, 80), name: clip(name, 80), email: clip(email, 120), role: clip(role, 40),
    iss: String(system), aud: "vera", iat: now, exp: now + ttl,
  };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = b64url(crypto.createHmac("sha256", secret).update(data).digest());
  return `${data}.${sig}`;
}

/**
 * Express handler for the token route. Mount it AFTER the system's own sign-in check.
 * { system, user: (req) => ({ sub, name, email, role }) | null, ttlSeconds? }
 * Responds { token, expiresIn } · 401 when there's no user · 503 when VERA_SIGNING_SECRET is missing.
 */
function veraTokenHandler({ system, user, ttlSeconds = 600 }) {
  if (!system) throw new Error("veraTokenHandler: system is required");
  if (typeof user !== "function") throw new Error("veraTokenHandler: user(req) is required");
  return async function veraToken(req, res) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const u = await user(req);
      if (!u || u.sub == null || u.sub === "") return res.status(401).json({ message: "Sign in first." });
      if (!process.env.VERA_SIGNING_SECRET) return res.status(503).json({ message: "VERA isn't set up on this server yet." });
      const token = signVeraToken({ ...u, system, ttlSeconds });
      return res.json({ token, expiresIn: Math.min(Number(ttlSeconds) || 600, MAX_TTL) });
    } catch (err) {
      console.warn("[vera-plugin] token:", err.message);
      return res.status(500).json({ message: "Couldn't prepare the VERA sign-in." });
    }
  };
}

module.exports = { VERSION, signVeraToken, veraTokenHandler };

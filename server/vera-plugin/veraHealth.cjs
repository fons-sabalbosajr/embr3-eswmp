/*!
 * VERA plugin, health part · v1.1.0
 * Copy this file unchanged from the VERA repo (integrations/vera-plugin/server/). Don't edit it in the
 * system: the system-specific lines go where you mount it (see README.md).
 *
 * It fills VERA's System Monitoring page for the system: requests and 5xx errors per minute, the
 * server's CPU, memory and disk, the database ping and the busiest endpoints (docs/HEALTH_CONTRACT.md
 * in the VERA repo). Two parts:
 *
 *   // ES modules (CommonJS: const { veraHealthCollector, veraHealthHandler } = require("./vera-plugin/veraHealth.cjs");)
 *   import veraHealth from "./vera-plugin/veraHealth.cjs";
 *   const { veraHealthCollector, veraHealthHandler } = veraHealth;
 *
 *   app.use(veraHealthCollector());            // early in app.js, before the routes
 *   app.get("/api/vera-plugin/health", veraHealthHandler({
 *     system: "dtrms",                                    // the system's id in VERA
 *     version: process.env.npm_package_version,
 *     db: () => mongoose.connection.db.admin().ping(),   // or: () => pool.query("SELECT 1")
 *   }));
 *
 * Private by design: the numbers are sent only to VERA. VERA signs each health check with the system's
 * signing secret, the one the system already has as VERA_SIGNING_SECRET for VERA Chat (header
 * X-VERA-Health-Sig: t=<unix seconds>,v1=<hex HMAC-SHA256 of "vera-health.<system>.<t>">, valid for
 * 5 minutes), so nothing new has to be set up. A shared VERA_HEALTH_KEY (header X-VERA-Health-Key)
 * also works. Anyone else gets only { "status": "ok" }, so a missing secret never makes the system
 * look down. It never returns personal data, query text, ids or stack traces: routes
 * are reported by their pattern (/api/employees/:id), not the address that was called.
 * No dependencies; the collector keeps about 5 minutes of timings in memory (capped).
 */
"use strict";

const os = require("os");
const fs = require("fs");
const crypto = require("crypto");

const VERSION = "1.1.0";
const WINDOW = 5 * 60000; // endpoint statistics cover the last 5 minutes
const MAX_ROUTES = 200;
const MAX_PER_ROUTE = 5000;
const startedAt = Date.now();

const state = { reqs: [], errs: [], routes: new Map(), cpuPrev: null, cpuLast: null };

const prune = (arr, ms) => {
  const cut = Date.now() - ms;
  while (arr.length && arr[0] < cut) arr.shift();
  return arr.length;
};
const round1 = (n) => Math.round(n * 10) / 10;

/** The route's pattern, e.g. "/api/employees/:id"; null when no route matched (static files, 404s). */
function routeKey(req) {
  const r = req.route && req.route.path;
  if (r == null) return null;
  const p = typeof r === "string" ? r : String(r);
  const base = req.baseUrl || "";
  return (base + (p === "/" && base ? "" : p)).slice(0, 160) || "/";
}

/**
 * Middleware: counts every finished request. opts.skip(req) → true leaves a request out (default: any
 * path ending in /health, so VERA's own checks don't count as traffic).
 */
function veraHealthCollector(opts = {}) {
  const skip = typeof opts.skip === "function" ? opts.skip : (req) => /\/health\/?$/.test(String(req.originalUrl || req.url || "").split("?")[0]);
  return function veraHealthCollect(req, res, next) {
    const at = Date.now();
    const t0 = process.hrtime.bigint();
    res.once("finish", () => {
      try {
        if (skip(req)) return;
        const err = res.statusCode >= 500;
        state.reqs.push(at);
        if (err) state.errs.push(at);
        if (state.reqs.length > 50000) prune(state.reqs, 60000);
        if (state.errs.length > 50000) prune(state.errs, 60000);
        const key = routeKey(req);
        if (!key) return;
        const name = `${req.method} ${key}`;
        let list = state.routes.get(name);
        if (!list) {
          if (state.routes.size >= MAX_ROUTES) return;
          list = [];
          state.routes.set(name, list);
        }
        list.push([at, Number(process.hrtime.bigint() - t0) / 1e6, err]);
        while (list.length && (list[0][0] < at - WINDOW || list.length > MAX_PER_ROUTE)) list.shift();
      } catch {
        /* monitoring must never break a request */
      }
    });
    next();
  };
}

/* ---------- Server resources ---------- */
function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}
state.cpuPrev = cpuTimes();

/** Whole-server CPU use (%) since the previous health check. */
function cpuPercent() {
  const now = cpuTimes();
  const dTotal = now.total - state.cpuPrev.total;
  if (dTotal <= 0) return state.cpuLast;
  const dIdle = now.idle - state.cpuPrev.idle;
  state.cpuPrev = now;
  state.cpuLast = round1(Math.min(100, Math.max(0, (1 - dIdle / dTotal) * 100)));
  return state.cpuLast;
}

/** Memory in use (%). On Linux it uses MemAvailable, so the file cache doesn't count as used. */
function memPercent() {
  try {
    const m = fs.readFileSync("/proc/meminfo", "utf8");
    const total = Number((/MemTotal:\s+(\d+)/.exec(m) || [])[1]);
    const avail = Number((/MemAvailable:\s+(\d+)/.exec(m) || [])[1]);
    if (total > 0 && avail >= 0) return round1((1 - avail / total) * 100);
  } catch {
    /* not Linux */
  }
  return round1((1 - os.freemem() / os.totalmem()) * 100);
}

/** Disk in use (%) on the volume holding `dir`; null where Node can't tell (before Node 18.15). */
function diskPercent(dir) {
  try {
    if (typeof fs.statfsSync !== "function") return null;
    const s = fs.statfsSync(dir);
    return s.blocks ? round1((1 - s.bavail / s.blocks) * 100) : null;
  } catch {
    return null;
  }
}

/** The busiest routes over the last 5 minutes: calls in that window, p95 (ms), error rate (0–1). */
function endpoints(top) {
  const cut = Date.now() - WINDOW;
  const out = [];
  for (const [name, list] of state.routes) {
    while (list.length && list[0][0] < cut) list.shift();
    if (!list.length) {
      state.routes.delete(name);
      continue;
    }
    const ms = list.map((x) => x[1]).sort((a, b) => a - b);
    const errs = list.reduce((n, x) => n + (x[2] ? 1 : 0), 0);
    const sp = name.indexOf(" ");
    out.push({
      method: name.slice(0, sp),
      path: name.slice(sp + 1),
      calls: list.length,
      p95: Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))]),
      errRate: Math.round((errs / list.length) * 10000) / 10000,
    });
  }
  return out.sort((a, b) => b.calls - a.calls).slice(0, top);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/** VERA's signature: X-VERA-Health-Sig "t=<unix s>,v1=<hex HMAC-SHA256(secret, 'vera-health.<system>.<t>')>". */
function signedByVera(header, secret, system) {
  if (!header || !secret || !system) return false;
  const parts = Object.fromEntries(String(header).split(",").map((p) => p.trim().split("=")).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = crypto.createHmac("sha256", secret).update(`vera-health.${system}.${t}`).digest("hex");
  return safeEqual(parts.v1, want);
}

const withTimeout = (p, ms) =>
  Promise.race([Promise.resolve(p), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms).unref?.())]);

/**
 * Route handler for VERA's health checks.
 * { system?: VERA's id for the system (needed for VERA's signature), signingSecret? = process.env.VERA_SIGNING_SECRET,
 *   version?: string | () => string, db?: () => Promise<any> (resolve = up; { ok:false } or reject = down;
 *   may resolve { pool } in %), diskPath? = process.cwd(), top? = 10, key? = process.env.VERA_HEALTH_KEY }
 */
function veraHealthHandler(opts = {}) {
  return async function veraHealth(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const key = opts.key != null ? opts.key : process.env.VERA_HEALTH_KEY;
    const secret = opts.signingSecret != null ? opts.signingSecret : process.env.VERA_SIGNING_SECRET;
    const byKey = !!key && safeEqual(req.headers["x-vera-health-key"], key);
    if (!byKey && !signedByVera(req.headers["x-vera-health-sig"], secret, opts.system)) {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ status: "ok" }));
    }

    let db;
    if (typeof opts.db === "function") {
      const t0 = Date.now();
      try {
        const r = await withTimeout(opts.db(), 3000);
        db = { ok: !(r === false || (r && r.ok === false)), ms: Date.now() - t0 };
        if (r && typeof r === "object" && Number.isFinite(r.pool)) db.pool = r.pool;
      } catch {
        db = { ok: false, ms: Date.now() - t0 };
      }
    }
    const version = typeof opts.version === "function" ? opts.version() : opts.version;
    const body = {
      status: db && !db.ok ? "down" : "ok",
      ...(version ? { version: String(version) } : {}),
      plugin: VERSION,
      uptime: Math.round((Date.now() - startedAt) / 1000),
      ...(db ? { db } : {}),
      metrics: {
        rpm: prune(state.reqs, 60000),
        errors: prune(state.errs, 60000),
        cpu: cpuPercent(),
        mem: memPercent(),
        disk: diskPercent(opts.diskPath || process.cwd()),
      },
      endpoints: endpoints(opts.top || 10),
    };
    if (body.metrics.cpu == null) delete body.metrics.cpu;
    if (body.metrics.disk == null) delete body.metrics.disk;
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
  };
}

module.exports = { veraHealthCollector, veraHealthHandler, VERSION };

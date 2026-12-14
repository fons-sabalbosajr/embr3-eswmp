# ESWMP developer notes

How ESWMP is built, for its developers: architecture, APIs, sign-in, data and diagnostics. Exported from ESWMP's help library (server/utils/veraAdminKnowledge.js) by server/scripts/exportVeraKnowledge.js.

## Developer notes

### What is the application architecture?

EMBR3 ESWMP is a React (Vite + Ant Design) single-page front-end talking to an Express/Node backend over a REST API, with MongoDB (Mongoose) for storage and Socket.IO for realtime updates. The backend is organized into routes/ (HTTP endpoints), models/ (Mongoose schemas), utils/ (shared logic — email, VERA, submission status, logging), middleware/ (auth), and services/ (sync/maintenance jobs). The front-end has an admin app (AdminHome) and an SLF portal (SLFPortal), sharing utils and components.

Related: How are the APIs structured? · How do database operations work?

Search terms: architecture, stack, structure, how is the app built, tech stack, overview, components.

### How are the APIs structured?

APIs are Express routers mounted under /api (e.g. /api/auth, /api/portal-auth, /api/data-slf, /api/notifications, /api/vera, /api/settings). Admin and portal clients both send a Bearer JWT; requireAnyAuth verifies the signature, while adminOnly/developerOnly/requirePermission add role- and permission-scoping. VERA's chat window is the central VERA (embr3-vera_ai plugin): /api/vera-plugin/token signs who the user is, /api/vera-plugin/health reports to VERA's System Monitoring, /api/vera-plugin/public-config says whether VERA shows on the sign-in pages. ESWMP's own /api/vera serves the in-page assessments (/api/vera/chat), /api/vera/notifications, /api/vera/onboarding, /api/vera/logs and (developer-only) /api/vera/insights and /api/vera/backlogs.

Related: How does authentication and authorization work? · What is the application architecture?

Search terms: api, apis, endpoint, endpoints, routes, rest, http.

### How does authentication and authorization work?

Auth uses signed JWTs (7-day expiry). Admin tokens carry { id, role } where role is admin or developer; portal tokens carry { id, role: 'portal_user' }. Passwords are bcrypt-hashed. Route guards live in middleware/auth.js: requireAnyAuth (any valid token), adminOnly (admin/developer), developerOnly, and requirePermission(key, level) which re-loads the fresh permission set from the DB so direct API calls can't bypass UI gates. Developer is recognized via utils/developerIdentity.js. (Actual secret values like JWT_SECRET are never disclosed.)

Related: How are the APIs structured? · What is the application architecture?

Search terms: auth, authentication, authorization, jwt, token, login, roles, permissions, rbac.

### How do database operations work?

Data persists in MongoDB via Mongoose models in server/models/ (User, UserPortal, DataSLF, SlfFacility, Notification, AppLog, AppSettings, etc.). Submission records (DataSLF) carry a status enum: pending | acknowledged | rejected | revert_requested | reverted, normalized through utils/submissionStatus.js. AppLog is TTL-indexed (30-day expiry). Connection health is mongoose.connection.readyState. Ask me for 'database status' to see the live connection state and document counts.

Related: What is the application architecture? · How do I check logs, diagnostics, and system health?

Search terms: database, db, mongo, mongodb, mongoose, schema, models, collection, persistence.

### What background services and jobs exist?

Backend services live in server/services/ and utils/: slfSyncRunner and syncBaselineClients (SLF/baseline sync), cleanupDuplicateClients, scheduledSubmissionWorker (portal submission scheduling), and the driveMaintenanceGuard for Drive uploads. The Automation Agent config in AppSettings is configuration-only and does not start pollers on its own. Socket.IO broadcasts realtime data-refresh/notification events.

Related: How do I check logs, diagnostics, and system health? · What is the application architecture?

Search terms: background, service, services, job, jobs, worker, cron, scheduled, sync, queue.

### How do I check logs, diagnostics, and system health?

Application events are written to the AppLog collection via utils/logger.js (writeLog level/action/message/meta) and surfaced in VERA Logs (/api/vera/logs) and the admin log views. Email delivery is logged as email.sent / email.failed. For live health, ask me 'system status', 'service health', or 'database status' and I'll report curated metrics (uptime, DB connection, email/AI/socket health, submission and user counts, 24h activity) from /api/vera/insights.

Related: What background services and jobs exist? · How do database operations work?

Search terms: logs, log, diagnostics, health, monitoring, status, metrics, uptime, errors, diagnostic.

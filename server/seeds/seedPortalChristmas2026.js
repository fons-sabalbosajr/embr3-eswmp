/**
 * Portal announcement — Christmas theme, 1 December 2026 to 6 January 2027.
 *
 * Written for PORTAL USERS (SLF operators, MENRO/CENRO officers, PCOs). Tells
 * them about the holiday decorations they will see (sidebar snow, parols in the
 * header, the decorated sign-in page), that nothing about how the portal works
 * has changed, and how to stop the snow if motion bothers them.
 *
 * Previews by default; publishes only with --apply (outward-facing — same
 * convention as seedPortalUpdatesNov2026c.js). It does NOT send the email; that
 * stays a separate, deliberate action in Developer Settings.
 *
 * Only one announcement is active at a time, so publishing this one REPLACES
 * the 1.10 release announcement (seedPortalUpdatesNov2026c.js, which would
 * have ended on 9 Dec 2026). Its window ends with the decorations, so it leaves
 * the login page by itself after 6 Jan 2027.
 *
 * Usage
 * -----
 *   node seeds/seedPortalChristmas2026.js            # preview, writes nothing
 *   node seeds/seedPortalChristmas2026.js --apply    # publish
 */
const mongoose = require("mongoose");
require("dotenv").config();

const AppSettings = require("../models/AppSettings");
const { connectMongo } = require("../config/mongo");

const APPLY = process.argv.includes("--apply");
const MONGODB_DNS_SERVERS = (process.env.MONGODB_DNS_SERVERS || "8.8.8.8,1.1.1.1")
  .split(",").map((v) => v.trim()).filter(Boolean);

const ANNOUNCEMENT_TITLE = "Christmas Theme - December 1, 2026 to January 6, 2027";

const ANNOUNCEMENT_MESSAGE = [
  "The SLF Portal is dressed up for the holidays. From December 1, 2026 to January 6, 2027 you will see:",
  "",
  "WHAT YOU WILL SEE",
  "• Snow falling in the side menu, and a Santa hat on the EMB logo.",
  "• Parols hanging in the middle of the top bar: star parols, capiz parols, and a lantern inspired by the Giant Lantern Festival of San Fernando, Pampanga.",
  "• A decorated sign-in page with snow and hanging parols.",
  "",
  "NOTHING ELSE HAS CHANGED",
  "• Data Entry, submissions, drafts, requests and every other feature work exactly as before.",
  "• The decorations never cover a button or field, and you can click through them.",
  "• They are removed automatically after January 6, 2027.",
  "",
  "IF THE MOVING SNOW BOTHERS YOU",
  "• Turn on Reduce motion in your device's accessibility settings (on Windows: Settings > Accessibility > Visual effects > Animation effects off). The snow stops and the parols stay still.",
  "",
  "Merry Christmas and a Happy New Year from EMB Region III.",
].join("\n");

function buildAnnouncementPayload() {
  return {
    enabled: true,
    type: "info",
    priority: "low",
    title: ANNOUNCEMENT_TITLE,
    summary: "Holiday decorations from Dec 1 to Jan 6: snow in the side menu, parols in the top bar and a decorated sign-in page. Nothing else changes.",
    message: ANNOUNCEMENT_MESSAGE,
    // 1 Dec 2026 00:00 to 6 Jan 2027 23:59, Philippine time (UTC+8) — the same
    // window as the decorations (front-end/src/components/holiday/holidaySeason.js).
    startAt: new Date("2026-11-30T16:00:00.000Z"),
    endAt: new Date("2027-01-06T15:59:59.000Z"),
    showOnLogin: true,
    showInPortal: true,
    dismissible: true,
    emailSubject: ANNOUNCEMENT_TITLE,
    emailMessage: ANNOUNCEMENT_MESSAGE,
  };
}

async function run() {
  const payload = buildAnnouncementPayload();

  if (!APPLY) {
    console.log("\nPREVIEW - nothing was written.\n");
    console.log(`Title    : ${payload.title}`);
    console.log(`Window   : ${payload.startAt.toISOString()} -> ${payload.endAt.toISOString()}`);
    console.log(`Shown    : on login=${payload.showOnLogin}, in portal=${payload.showInPortal}, dismissible=${payload.dismissible}`);
    console.log(`Summary  : ${payload.summary}`);
    console.log("\n--- message as portal users will read it ---\n");
    console.log(payload.message);
    console.log("\n-------------------------------------------\n");
    console.log("Run again with --apply to publish. It replaces the current active announcement. No email is sent by this script.\n");
    return;
  }

  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await connectMongo(process.env.MONGODB_URI, { dnsServers: MONGODB_DNS_SERVERS });

  let settings = await AppSettings.findOne();
  if (!settings) settings = new AppSettings();

  let item = (settings.portalAnnouncements || []).find((a) => a.title === ANNOUNCEMENT_TITLE);

  // Only one announcement is active at a time.
  settings.portalAnnouncements.forEach((a) => { a.enabled = false; });

  let created = false;
  if (!item) {
    settings.portalAnnouncements.push(payload);
    item = settings.portalAnnouncements[settings.portalAnnouncements.length - 1];
    item.createdBy = "christmas 2026 seed";
    created = true;
  } else {
    Object.assign(item, payload);
  }

  // The flat copy the login page reads (GET /settings/app also re-derives it).
  settings.portalAnnouncementActiveId = item._id;
  settings.portalAnnouncementEnabled = true;
  settings.portalAnnouncementType = payload.type;
  settings.portalAnnouncementTitle = payload.title;
  settings.portalAnnouncementMessage = payload.message;
  settings.portalAnnouncementStartAt = payload.startAt;
  settings.portalAnnouncementEndAt = payload.endAt;
  settings.portalAnnouncementShowOnLogin = payload.showOnLogin;
  settings.portalAnnouncementShowInPortal = payload.showInPortal;
  settings.portalAnnouncementDismissible = payload.dismissible;
  settings.portalAnnouncementCtaLabel = "";
  settings.portalAnnouncementCtaUrl = "";

  await settings.save();
  console.log(`${created ? "Created" : "Updated"} portal announcement: ${ANNOUNCEMENT_TITLE}`);
  console.log("It is now the active announcement for portal users (no email sent).");
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error("Failed:", error.message);
  try { await mongoose.disconnect(); } catch { /* already closed */ }
  process.exit(1);
});

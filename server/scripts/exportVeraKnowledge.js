/**
 * Export ESWMP's VERA help library to Markdown for the central VERA's knowledge library.
 *
 *   node scripts/exportVeraKnowledge.js            (from server/)
 *
 * Writes docs/vera-knowledge/:
 *   eswmp-slf-portal-user-guide.md   utils/veraKnowledge.js        KNOWLEDGE_BASE
 *   eswmp-admin-guide.md             utils/veraAdminKnowledge.js   ADMIN_KNOWLEDGE_BASE
 *   eswmp-developer-notes.md         utils/veraAdminKnowledge.js   DEVELOPER_KNOWLEDGE_BASE
 * eswmp-sign-in-and-account-help.md is written by hand (its old source, the public chat's
 * knowledge base, was removed with the built-in chat) and is left alone here.
 *
 * The central VERA copies these pages into its library with
 *   node scripts/syncSystemKnowledge.js eswmp <path-to-embr3-eswmp>     (in the VERA repo)
 * which sets who may read each page from its file name: …admin… → "Division heads and up",
 * …developer… → "Developers only", anything else → "All office users".
 *
 * The .js knowledge bases stay the source: ESWMP still uses them for the upload assessments and
 * the first reply on support tickets. Run this after changing them, then the VERA sync.
 */
const fs = require("fs");
const path = require("path");

const portal = require("../utils/veraKnowledge");
const admin = require("../utils/veraAdminKnowledge");

const OUT = path.join(__dirname, "..", "..", "docs", "vera-knowledge");

const CATEGORY_TITLES = {
  submission: "Submitting disposal data",
  submissions: "Submissions",
  baseline: "Baseline data",
  hauler: "Accredited haulers",
  haulers: "Accredited haulers",
  cells: "Disposal cells",
  upload: "Uploads",
  account: "Your account",
  support: "Support",
  status: "Submission statuses",
  errors: "Errors and validation messages",
  meta: "About VERA and the portal",
  accounts: "Accounts",
  dashboard: "Dashboard and map",
  prevention: "Prevention Measures",
  reports: "Reports",
  reconciliation: "Reconciliation",
  "slf-data": "SLF data",
  developer: "Developer notes",
};
const titleOf = (category) =>
  CATEGORY_TITLES[category] ||
  String(category || "General")
    .replace(/[-_]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());

function page({ title, intro, kb }) {
  const byId = new Map(kb.map((e) => [e.id, e]));
  const groups = new Map();
  for (const entry of kb) {
    const key = titleOf(entry.category);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const out = [`# ${title}`, "", intro, ""];
  for (const [group, entries] of groups) {
    out.push(`## ${group}`, "");
    for (const e of entries) {
      out.push(`### ${String(e.question).trim()}`, "", String(e.answer).trim(), "");
      const related = (e.related || []).map((id) => byId.get(id)?.question).filter(Boolean);
      if (related.length) out.push(`Related: ${related.join(" · ")}`, "");
      if (e.keywords?.length) out.push(`Search terms: ${e.keywords.join(", ")}.`, "");
    }
  }
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

const PAGES = [
  {
    file: "eswmp-slf-portal-user-guide.md",
    title: "ESWMP SLF Portal user guide",
    intro:
      "How-to help for the SLF Portal of the Ecological Solid Waste Management Pipeline (ESWMP, EMB Region III), " +
      "for signed-in sanitary landfill (SLF) operators: LGUs and private facilities. Each section answers one " +
      "question and names the page, tab and buttons to use. Exported from ESWMP's help library " +
      "(server/utils/veraKnowledge.js) by server/scripts/exportVeraKnowledge.js.",
    kb: portal.KNOWLEDGE_BASE,
  },
  {
    file: "eswmp-admin-guide.md",
    title: "ESWMP administrator guide",
    intro:
      "How-to help for EMB Region III staff in the ESWMP admin app: reviewing SLF submissions, facilities and " +
      "portal accounts, the dashboard and map, Prevention Measures and reports. Exported from ESWMP's help " +
      "library (server/utils/veraAdminKnowledge.js) by server/scripts/exportVeraKnowledge.js.",
    kb: admin.ADMIN_KNOWLEDGE_BASE,
  },
  {
    file: "eswmp-developer-notes.md",
    title: "ESWMP developer notes",
    intro:
      "How ESWMP is built, for its developers: architecture, APIs, sign-in, data and diagnostics. Exported from " +
      "ESWMP's help library (server/utils/veraAdminKnowledge.js) by server/scripts/exportVeraKnowledge.js.",
    kb: admin.DEVELOPER_KNOWLEDGE_BASE,
  },
];

fs.mkdirSync(OUT, { recursive: true });
for (const p of PAGES) {
  const text = page(p);
  const target = path.join(OUT, p.file);
  const before = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  if (before === text) {
    console.log(`= docs/vera-knowledge/${p.file}`);
    continue;
  }
  fs.writeFileSync(target, text);
  console.log(`${before ? "↻" : "+"} docs/vera-knowledge/${p.file} (${p.kb.length} sections)`);
}

# ESWMP administrator guide

How-to help for EMB Region III staff in the ESWMP admin app: reviewing SLF submissions, facilities and portal accounts, the dashboard and map, Prevention Measures and reports. Exported from ESWMP's help library (server/utils/veraAdminKnowledge.js) by server/scripts/exportVeraKnowledge.js.

## Submissions

### How do I approve or acknowledge a disposal submission / schedule?

Open SLF Waste Generators (Submissions). Select the pending submission to review its details, then use Acknowledge to accept it or Revert to send it back for correction with a reason. Reverting or rejecting notifies the portal user. Acknowledged submissions may still need their cells organized before they're complete.

Related: Why is a submission marked incomplete? · How do I revert or reject a submission, and what's the difference? · What do the submission statuses mean?

Search terms: approve, acknowledge, accept, disposal schedule, submission, review submission, confirm.

### How do I revert or reject a submission, and what's the difference?

Revert sends a submission back to the portal user to fix and resubmit (you provide a reason). Reject marks it as not accepted and locks it. Both notify the portal user. Use Revert for correctable issues and Reject only when the submission should not proceed at all.

Related: How do I approve or acknowledge a disposal submission / schedule? · What do the submission statuses mean?

Search terms: revert, reject, send back, correction, reason, difference.

### Why is a submission marked incomplete?

A submission reads as incomplete when required data is missing or its waste hasn't been fully placed into disposal cells. Common causes: transport entries without an assigned cell, a missing hazardous waste code, or a vehicle without capacity. Acknowledged submissions with unplaced waste still appear under cell organization until every record is assigned. VERA explains what 'incomplete' means but cannot confirm a specific record's live state — open the submission to see its checklist.

Related: How do I approve or acknowledge a disposal submission / schedule? · What do the submission statuses mean?

Search terms: incomplete, why incomplete, missing, unassigned, not complete, organize cells, cells.

### What do the submission statuses mean?

Pending = awaiting your review. Acknowledged = accepted (may still need cells organized). Revert Requested / Reverted = sent back for correction. Rejected = not accepted and locked. On the SLF Location Map these map to marker colours; the map keys each SLF to its latest disposal-calendar record.

Related: What do the SLF Location Map markers and statuses mean? · How do I approve or acknowledge a disposal submission / schedule?

Search terms: status, statuses, pending, acknowledged, reverted, rejected, what does status mean, meaning.

## Accounts

### Where can I update an SLF account or facility record?

SLF facility records live under SLF Monitoring — open the facility to view or edit its details. Portal user accounts (the people who submit) are managed under the SLF Waste Generators / portal users area. Changes save to the facility master record and reflect on the dashboard and map.

Related: How do I read the dashboard cards, charts, and filters? · How do I review Prevention Measures and document summaries?

Search terms: update slf, slf account, edit facility, facility record, update facility, portal user, account.

## Dashboard and map

### What do the SLF Location Map markers and statuses mean?

Each SLF marker reflects that facility's latest Disposal Calendar record: blue ✓ acknowledged, yellow ◷ pending, orange ↻ pending resubmission, orange ↺ reverted, red ⊘ rejected, red ✕ non-operational, gray ○ no submission, and light-gray – when the SLF has no calendar record yet. The legend beside the map lists every state; markers refresh automatically when submissions change.

Related: What do the submission statuses mean? · How do I read the dashboard cards, charts, and filters?

Search terms: map, marker, markers, location map, colour, color, legend, gray, no data.

### How do I read the dashboard cards, charts, and filters?

Dashboard analytics show Waste Submission Trends, Most Active Portal Users (ranked), and Waste Volume by SLF — waste volumes are shown in tons. Capacity gauges show each SLF's cell utilization. Use the province/status filters and the date control to narrow the view; 'See More' opens a full breakdown. Figures come from acknowledged submission data.

Related: What do the SLF Location Map markers and statuses mean? · Where can I generate a report?

Search terms: dashboard, chart, charts, card, cards, filter, filters, capacity gauge, waste volume, tons, trends, active users.

## Prevention Measures

### How do I review Prevention Measures and document summaries?

Open the Prevention Measures panel from the dashboard's Prevention modal (Trash Slide / Fire Prevention). Each SLF shows its Official Prevention Measures Narrative and its uploaded documents. Use 'Generate summary' to have VERA read a supported document (PDF/DOCX/TXT) and produce a separate, clearly-labeled document summary with a source reference. Summaries are guidance from the document text, not a replacement for the official narrative; unreadable or protected files show a warning instead.

Related: Where can I update an SLF account or facility record? · How do I read the dashboard cards, charts, and filters?

Search terms: prevention, prevention measures, fire prevention, trash slide, document summary, summarize, narrative.

## Reports

### Where can I generate a report?

Reports are generated from the relevant module — submission/disposal reports from SLF Waste Generators and SLF Monitoring, and program reports from their respective SWM Program pages. Look for the export/report action in the page toolbar. Apply the filters you want first; the report reflects the current filtered view.

Related: How do I read the dashboard cards, charts, and filters?

Search terms: report, reports, generate report, export, download, submission report.

## Reconciliation

### Which LGU client records aren't linked, and how do I reconcile them?

Open the LGUs Served tab. When some municipality clients don't match the official masterlist, a red 'Reconcile unlinked (N)' button appears — it opens the reconciliation panel. There, each unlinked record shows a finding (exact / probable / multiple / none / invalid) and masterlist suggestions with a confidence level. Accept a suggestion to link it (adds an approved alias — non-destructive — and records an audit entry), pick another masterlist entry, or flag it for manual review. Matching is deterministic first (exact name+province, then approved alias), then fuzzy WITHIN the same province only — never across provinces, and suggestions only come from the encoded masterlist. Unlinked records are excluded from the official served-LGU count until reviewed, so 'verified served' and 'unverified' are shown separately. A record is excluded from the served count when its municipality value doesn't resolve to a masterlist entry (wrong/blank province, spelling variant with no alias, or a value not in the masterlist).

Related: How do I read the dashboard cards, charts, and filters? · Where can I update an SLF account or facility record?

Search terms: unlinked, lgu reconciliation, reconcile, not linked, masterlist, municipality, served lgu, unverified, duplicate municipality, coverage, psgc, alias, why is this excluded, manual review, match.

### Why might a total look inconsistent or inflated?

Served-LGU counts are by unique municipality (masterlist id), so barangays, duplicate client records, and a municipality served by several haulers/SLFs each count once — a raw client-row count will look higher than the served-municipality count, and that's expected. If a dashboard and a list seem to disagree, check whether one is counting transactions/rows and the other unique municipalities, and whether unlinked records are being excluded. For unlinked municipalities, use LGU Reconciliation. VERA points you to the authoritative view but can't confirm live figures itself.

Related: Which LGU client records aren't linked, and how do I reconcile them? · How do I read the dashboard cards, charts, and filters?

Search terms: inconsistent, mismatch, inflated, total different, why total, duplicate, counts don't match, reconcile totals, unusual total.

## Support

### Where do portal users' support tickets appear?

Portal users raise tickets from VERA on the portal side; they arrive in the admin support/messaging area where you can reply and set a status (open / in progress / resolved). Use Messaging to send announcements or direct messages to portal users.

Related: Where can I update an SLF account or facility record?

Search terms: ticket, tickets, support, help request, portal user question, respond.

## SLF data

### How do I attach a document or image to an SLF record?

Open SLF Monitoring, edit the SLF record, then use the tab for the file type: Documents (PDF/Word/Excel/PowerPoint), Gallery (images), Commitment File and Progress Report (Compliance tab), or Preventive Measures. In the Documents and Gallery tables, use the upload button in the Actions column of the row — a progress bar shows the percentage while the file transfers, and the row's Status turns to Ready when it finishes. Nothing is attached until you SAVE the SLF record, so always save after uploading. Limit is 200 MB per file.

Related: Why did my document or image upload fail? · Where can I update an SLF account or facility record?

Search terms: upload, attach, attachment, document, documents, image, images, photo, photos, media, file, files, slf data table, data table, gallery, commitment file, progress report, replace file, drag and drop.

### Why did my document or image upload fail?

Check these in order: (1) the upload buttons are greyed out when a Developer has switched on Drive Maintenance Mode — the admin header shows a maintenance banner while it is on; (2) the file must be under 200 MB and an accepted type (PDF, Word, Excel, PowerPoint, or an image) — the Documents table rejects other types; (3) a failed upload now shows a red error toast naming the file and the reason, and the row Status shows Error, so re-read that message; (4) if uploads fail for every file, the Google Drive connection may need re-authorizing — a Developer can confirm with Developer Settings → Google Drive Access → Test Connection and Test Upload. Files still attach if you save the record after a successful upload; a failed upload attaches nothing.

Related: How do I attach a document or image to an SLF record?

Search terms: upload failed, upload not working, cannot upload, can't upload, unable to upload, upload error, file not uploading, failed, stuck, no progress, upload disabled, drive unavailable, maintenance.

## About VERA and the portal

### What can VERA help me with here?

I'm VERA (Virtual Environmental Response Assistant). On the Admin Portal I explain pages, features, dashboard values, statuses, filters, and common workflows — approving submissions, updating SLF accounts, reading the map, reviewing Prevention Measures, and generating reports. I give guidance, not confirmed record data, and I can't help with developer-only or system-configuration functions.

Related: How do I approve or acknowledge a disposal submission / schedule? · How do I read the dashboard cards, charts, and filters? · What do the SLF Location Map markers and statuses mean?

Search terms: what can you do, who are you, help me, vera, capabilities, what is vera.

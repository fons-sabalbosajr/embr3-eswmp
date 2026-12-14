# ESWMP SLF Portal user guide

How-to help for the SLF Portal of the Ecological Solid Waste Management Pipeline (ESWMP, EMB Region III), for signed-in sanitary landfill (SLF) operators: LGUs and private facilities. Each section answers one question and names the page, tab and buttons to use. Exported from ESWMP's help library (server/utils/veraKnowledge.js) by server/scripts/exportVeraKnowledge.js.

## Submitting disposal data

### What information is required to submit?

A submission needs: your Waste Generator (company) information, saved Baseline Data, the Date of Disposal, and at least one transport entry. Each transport entry requires a disposal ticket no., hauler, plate number, actual volume, waste type, and a disposal cell. A Hazardous Waste Code is required for every Treated Hazardous Waste entry. All volumes use your declared baseline unit.

Related: How do I submit disposal data? · Why is Review & Submit disabled? · Common validation errors and how to fix them

Search terms: required, requirement, need, needed, mandatory, submit, submission, what do i need, fields, information, complete.

### How do I submit disposal data?

Go to Data Entry, complete the Basic Information, Baseline, and Waste Generator Information tabs, add your transport entries, then use Review & Submit. The button stays disabled until every requirement is met — hover it to see exactly what is still missing. The server re-validates everything again when you submit.

Related: What information is required to submit? · Why is Review & Submit disabled?

Search terms: how to submit, submit disposal, send data, file, encode, data entry, review and submit, review & submit, steps to submit, submission steps.

### Why is Review & Submit disabled?

Review & Submit is disabled while any requirement is unmet — incomplete company/baseline/disposal info, a missing disposal cell or hazardous code, a vehicle without capacity, an unresolved reverted submission, or past submissions still needing Organize Cells. Hover the button for the exact checklist. The server re-validates everything again on submit.

Related: What information is required to submit? · Common validation errors and how to fix them · I have approved submissions with unassigned waste — what now? · How do I edit a submitted entry?

Search terms: review submit disabled, button disabled, cannot submit, can't submit, greyed out, grayed out, why disabled, blocked, submit disabled.

### How do I edit a submitted entry?

Open Submission History, select the record, and send a Request Edit. The admin team approves or rejects it. If a submission is reverted, correct and resubmit it — an unresolved revert older than 24 hours blocks new submissions.

Related: How do I read Submission History and statuses? · Why is Review & Submit disabled? · How do I update baseline data?

Search terms: edit submitted, edit submission, change submission, request edit, correct, reverted, revert, resubmit, modify entry.

### Why do I still have to choose a disposal cell for each vehicle?

You should not have to, if the entry is already placed. When a transport entry has a disposal cell — set through **Assign to Cell**, carried in from an upload, or chosen on the entry itself — every vehicle on that entry now inherits that placement, and the form no longer asks you to choose one again.

The inheritance is real, not just a relaxed check: the placement is written onto each vehicle when you save. That matters because EMB's side reads the cell from each vehicle and ignores the entry-level one when vehicles are present — so a vehicle left without a cell was counted as unplaced waste, and the entry came back to you in Organize Cells even though you had already placed it.

You are still asked for a cell when nothing is placed yet. If a vehicle genuinely went to a different cell from the rest of the entry, set that vehicle's own cell — a placement of its own always wins over the inherited one. And if your facility currently has no cell that can accept waste, you are not blocked on choosing one; there is nothing to choose, and the Organize Cells step will ask once a cell reopens.

Related: How do I organize and assign SLF cells? · I have approved submissions with unassigned waste — what now? · What information is required to submit?

Search terms: choose a cell, select a cell, assign a disposal cell, cell for each vehicle, already placed, cell already, why do i have to pick a cell, per vehicle cell, assign to cell, cell placement, placed cell, disposal cell required.

### How do I add a transport entry step by step?

Add Transport Entry is now a short sequence of steps at the top of the form:

1. **Trip** — the Disposal/Trip Ticket No. and the accredited hauler.
2. **Vehicles & Waste** — each vehicle's plate number, capacity, waste volume, waste type and disposal cell.
3. **Additional Details** — only shown when EMB has added extra fields for your facility.
4. **Review** — the total waste volume and where each vehicle's waste goes; **Add Entry** saves it.

The steps work like tabs: click any step to jump to it, or use **Back** and **Next**. If something is missing when you save, the step with the problem turns red with a count and the form opens on it. When you are editing an entry that is already saved, **Update Entry** is available on every step, so a one-field correction does not need you to walk to the end.

Related: What information is required to submit? · Why do I still have to choose a disposal cell for each vehicle?

Search terms: add transport entry, transport entry, step by step, steps, next step, trip step, vehicles & waste, vehicles and waste, review step, add entry, entry form, edit transport entry, update entry.

### Can I save the correction of a reverted entry as a draft or schedule it?

Yes. While you are correcting a reverted entry (Edit & Resubmit), **Save as Draft** and **Schedule** keep your correction linked to that reverted entry. When the draft is submitted — by you from Drafts & Scheduled, or automatically at the scheduled time — it **resubmits the reverted entry in place**: same record, same ID No., back to Pending for EMB's review.

It is never filed as a new submission. Before this change a correction saved as a draft came back as a separate new entry, the reverted one stayed reverted, and after 24 hours it blocked your next submission. Saving the correction again updates the same draft rather than creating a second copy, and your resubmit note travels with it.

Related: What happens when I submit a correction from Drafts & Scheduled? · How do I edit a submitted entry?

Search terms: save my correction, correction as a draft, draft correction, schedule correction, schedule the resubmission, resubmit later, save correction, finish later, reverted entry draft, edit and resubmit draft.

### What happens when I submit a correction from Drafts & Scheduled?

A draft or schedule that corrects a reverted entry is labelled **Correction of SLF-…** in Drafts & Scheduled. Submitting it resubmits that entry — the confirmation says **Resubmitted** — and the entry goes back to Pending.

If the entry was already resubmitted another way (for example straight from Data Entry), the saved copy is no longer needed: the portal cancels it with the reason, and if it is submitted anyway it is refused with a message saying the entry is no longer reverted, so an older copy can never overwrite a newer correction. A scheduled correction that cannot go through is marked failed at once rather than retried.

Related: Can I save the correction of a reverted entry as a draft or schedule it? · How do I edit a submitted entry?

Search terms: drafts & scheduled, drafts and scheduled, correction of, submit a correction, scheduled resubmission, no longer reverted, already resubmitted, correction tag, draft resubmits, submit draft correction.

### How do I read the Submission Details and generate my report?

In **Submission History**, open any row to see its Submission Details. The waste-entries and hauler tables now fit the window: long ticket numbers, hauler names, client lists and addresses wrap onto a second line instead of making the table scroll sideways.

**Generate Report** (top of Submission History) builds your disposal report for the period you choose. While it is open it updates on its own when EMB approves, reverts or acknowledges something, or a new submission is recorded — the tag beside "Generated" shows **Live** and the time of the last update. Print / Save as PDF and the Word download use the figures on screen at that moment.

Related: How do I read Submission History and statuses? · When does my Submission Breakdown update after EMB approves a resubmission?

Search terms: submission details, details window, waste entries table, generate report, my report, disposal report, print my report, live report, report updates, submission history report.

### When does my Submission Breakdown update after EMB approves a resubmission?

Right away. The **Submission Breakdown** on Overview counts your submissions by status (Pending, Approved, Reverted). A resubmission is the same record as the reverted entry, so when EMB approves it, that entry moves from Pending to Approved in the chart within seconds — no page refresh needed.

If an approval arrived while the list was still loading, the portal now re-reads it as soon as that load finishes, instead of keeping the older figures for a couple of minutes. A reverted entry only stays under Reverted if its correction was filed as a separate new submission — corrections saved as drafts now always resubmit the original, so this no longer happens.

Related: How do I read Submission History and statuses? · Can I save the correction of a reverted entry as a draft or schedule it?

Search terms: submission breakdown, breakdown chart, approved count, pending count, reverted count, resubmission approved, after approval, status chart, overview breakdown, still shows reverted, still pending.

### Do I have any backlogs / what is still pending before I can submit?

Ask me “do I have any backlogs?” or “why can't I submit?” and I check your own account live: unresolved reverted submissions, past submissions still needing Organize Cells (unassigned disposal cells or missing Truck Capacity), your account/verification status, whether submission access is enabled, and whether your assigned SLF is operational. I name each outstanding item and the exact action to clear it. One thing I cannot see is the form you are typing into right now — Date of Disposal, transport entries, each entry's disposal cell and hazardous waste code are checked in your browser, so hover the disabled Review & Submit button for that live checklist.

Related: Why is Review & Submit disabled? · How do I organize and assign SLF cells? · How do I edit a submitted entry?

Search terms: backlog, backlogs, pending, outstanding, incomplete, remaining, what do i need, still need, left to do, blocked, blocker, why can't i submit, cannot submit, review submit disabled, greyed out, not ready, requirements, to do, unfinished.

## Accredited haulers

### How do I add and select accredited haulers?

Add your accredited haulers (with their vehicles) on the Baseline / Accredited Haulers tab before your first submission. When encoding a transport entry, pick the hauler and plate number from your accredited list so the portal can validate the truck against its registered capacity.

Related: What are Hauler Clients and where do they show? · Is Vehicle Capacity required? · What file formats can I upload?

Search terms: hauler, haulers, accredited, add hauler, select hauler, vehicle, plate number, transport, trucking.

### What are Hauler Clients and where do they show?

Hauler Clients are the private-sector clients associated with an accredited hauler. They appear in a Hauler Clients column right after the Hauler Name in your Waste Generator Information and in the admin submission view. Leave it blank if a hauler has no clients — it shows as “—”.

Related: How do I add and select accredited haulers?

Search terms: hauler client, hauler clients, client, clients, private sector, waste generator information, column.

### Is Vehicle Capacity required?

Every accredited-hauler vehicle must have a Vehicle Capacity greater than 0. For Truck Capacity: it is REQUIRED on every uploaded disposal row (the parser and server reject a missing or zero value), and OPTIONAL when you add a transport entry manually — any missing historical truck capacity is completed later in Organize Cells. A present value must always be greater than 0.

Related: How do I add and select accredited haulers? · How do I organize and assign SLF cells? · Common validation errors and how to fix them

Search terms: vehicle capacity, truck capacity, capacity, required capacity, zero, greater than 0, capacity required.

### Which of my haulers or clients are incomplete — missing an address, a province, or clients?

Ask me and I check your own baseline live and name the records, not just the count. I look at four things:

• Haulers with no clients — the most disruptive. Every disposal row is attributed through Hauler → Client, so a hauler with an empty client list cannot have a single trip uploaded against it.
• Haulers with no Office Address — fix in Baseline Data → Accredited Haulers → Edit → Office Address. Note that Office Address is an OPTIONAL column of the hauler bulk upload and a blank cell means "keep what is stored", so re-uploading a file that leaves it empty will not fill it in; the value has to be supplied in the file or typed in.
• Clients with no Client Type, Province or City/Municipality — the province is what classifies a client within or outside Region 3, so these reach EMB as incomplete records and are left out of the regional figures.
• Clients with no address.

For bulk work: open a hauler, use Export Client List, correct the file in Excel and upload it back through Upload Client List — the export and the uploader are the same format by construction. A blank cell never clears a stored value, so you can fill in just the column you are correcting.

Related: What are Hauler Clients and where do they show? · How do I add and select accredited haulers? · My client is inside Clark Freeport Zone — how do I encode a special economic zone as the municipality? · What file formats can I upload?

Search terms: incomplete, missing address, no address, office address, hauler address, client address, missing province, missing municipality, no clients, hauler has no clients, complete the baseline, update addresses, which haulers, data completeness, encode address.

### My client is inside Clark Freeport Zone — how do I encode a special economic zone as the municipality?

Pick the zone itself. Special economic zones and freeports are listed in the client's City/Municipality picker under their host province, alongside the ordinary municipalities and labelled "special economic zone".

They have to be listed separately because they are not political subdivisions: Clark Freeport Zone straddles Angeles City, Mabalacat and Porac in Pampanga plus Bamban and Capas in Tarlac and is administered by a zone authority rather than by any of them, so it appears nowhere in the national PSGC list the picker is otherwise built from. A zone that spans two provinces is offered under both — pick the province the client is actually in.

The zones available include Clark Freeport Zone, Clark Special Economic Zone, New Clark City, Subic Bay Freeport Zone, the Freeport Area of Bataan, Bataan Economic Zone and the Aurora Pacific Economic Zone and Freeport, plus the major zones outside Region III. Do NOT substitute a neighbouring municipality for a client inside a zone: it puts the trip against an LGU that has no responsibility for the waste and distorts the served-LGU counts. If the zone you need is genuinely missing, email eswmr3@emb.gov.ph and EMB Region III can encode it.

Related: Which of my haulers or clients are incomplete — missing an address, a province, or clients? · What are Hauler Clients and where do they show?

Search terms: clark, clark freeport, freeport, freeport zone, subic, subic bay, special economic zone, ecozone, economic zone, peza, sbma, afab, freeport area of bataan, apeco, new clark city, cannot find municipality, municipality not in the list, zone, cdc, bcda.

### What columns does the Accredited Haulers Excel upload accept?

Thirteen columns: Hauler Name and Number of Trucks (both required), Office Address, Plate Number, Vehicle Type, Capacity, Capacity Unit, Clients, Client Type, Client Address, Client Region, Client Province and Client City/Municipality. The three client location columns let a bulk update record everything the Add Hauler form asks for — Client Province is what classifies a client inside or outside Region 3, so supply it for every new client. A blank optional cell keeps the value already saved; it never clears one. Download Sample Template writes exactly these columns with a worked example.

Related: How many rows does a hauler need if it serves several clients? · How do I use Export Hauler Data to update haulers in bulk? · How do I add and select accredited haulers?

Search terms: hauler upload, upload haulers, hauler columns, excel columns, csv columns, accredited hauler upload, hauler template, required columns, client region, client province, client city, client municipality, upload format.

### How many rows does a hauler need if it serves several clients?

One row describes one vehicle, and clients belong to the hauler rather than to the truck on their row — so you never match clients to trucks. A hauler needs as many rows as the LARGER of: its number of vehicles, or its number of client groups (at least one). A client group is a set of clients sharing the same Client Type, Client Address, Client Region, Client Province and Client City/Municipality — those can be listed together in one Clients cell, separated by commas. If a hauler has more client groups than vehicles, the extra rows simply carry no Plate Number; they add no vehicle. Repeat the Hauler Name and Number of Trucks on every row of the same hauler.

Related: What columns does the Accredited Haulers Excel upload accept? · How do I upload a client list for just one hauler?

Search terms: how many rows, multiple clients, several clients, many clients, one row, rows per hauler, client group, clients only row, no plate number, hauler rows, layout.

### How do I use Export Hauler Data to update haulers in bulk?

Export Hauler Data writes your current haulers in exactly the columns the uploader reads, so it is an editable worksheet rather than a report: download it, correct or add rows in Excel, then upload it back through Upload Excel/CSV. Starting from the export is the safer path, because the hauler and client names then match what is stored letter for letter — and matching is by name, so a retyped name creates a second hauler instead of updating the first. Inside Edit Accredited Hauler there is also an Export Hauler Data button for that one hauler on its own.

Related: What columns does the Accredited Haulers Excel upload accept? · How many rows does a hauler need if it serves several clients?

Search terms: export hauler data, export haulers, edit in excel, round trip, re-upload, bulk edit, bulk update haulers, download my haulers.

### How do I upload a client list for just one hauler?

Each row in the Accredited Haulers table has a client-list action that opens that hauler with Export Client List and Upload Client List. The sheet has six columns — Client Name and Client Type (required), plus Client Address, Region, Province and City/Municipality — and deliberately NO Hauler Name column, because the hauler is the one you opened, so a bulk client update cannot land on the wrong hauler. Clients are matched by name: an existing name updates that client, a new one adds it. A client being ADDED needs a Client Type and a Province, the same details the Add Client form asks for; a client being updated can fill one field and leave the rest blank. Nothing is ever removed by an upload — delete a client in the Clients table instead.

Related: How many rows does a hauler need if it serves several clients? · What does VERA check when I upload haulers or a client list? · What are Hauler Clients and where do they show?

Search terms: client list, upload client list, export client list, clients per hauler, one hauler clients, client upload, bulk clients, client template.

### What does VERA check when I upload haulers or a client list?

When an upload preview validates cleanly, I review it before you import and report what is legal but probably wrong: a hauler or client name that closely resembles one you already have without matching it (which would ADD a second record instead of updating the first), a truck capacity or truck count that looks implausible, a fleet count that disagrees with the plate numbers supplied, a new client with no province, and an LGU recorded as Private or the reverse. I am a second opinion, never a gate — I cannot block your import, and if I am unavailable your file is still valid and can be imported. You can also re-assess after editing rows in the preview.

Related: How do I upload a client list for just one hauler? · What columns does the Accredited Haulers Excel upload accept?

Search terms: vera assessment, vera check, vera review, assess upload, before import, risky rows, near match, duplicate hauler, second opinion.

### What changed in the Accredited Haulers section?

Five changes to bulk hauler maintenance. (1) The Accredited Haulers upload now carries Client Region, Client Province and Client City/Municipality. (2) Export Hauler Data writes the exact columns the uploader reads, so an export can be corrected in Excel and uploaded straight back. (3) The upload format guide now explains ROW LAYOUT with a worked example — how many rows a hauler needs when it serves several clients. (4) Each hauler row has a new client-list action for exporting and uploading that one hauler's clients on a six-column sheet with no Hauler Name column. (5) I now review a validated upload before you import it and flag rows that look wrong without blocking you. You can replay the guided tour any time from What's New Tour.

Related: What columns does the Accredited Haulers Excel upload accept? · How many rows does a hauler need if it serves several clients? · How do I use Export Hauler Data to update haulers in bulk? · How do I upload a client list for just one hauler? · What does VERA check when I upload haulers or a client list?

Search terms: what changed, what's new, whats new, new feature, new features, update, changes today, new process, recent changes, tour.

## Disposal cells

### How do I organize and assign SLF cells?

Open Organize Cells from the menu. For each unassigned waste record, pick an open (active, not full) disposal cell; you can also complete any missing historical truck capacity there. Use the checkboxes and the bulk-assign bar to place many rows at once, then Save Placement.

Related: I have approved submissions with unassigned waste — what now? · Is Vehicle Capacity required?

Search terms: organize cells, assign cell, assign cells, disposal cell, cell, placement, place waste, bulk assign, save placement, unassigned.

### I have approved submissions with unassigned waste — what now?

Approved submissions that still contain waste not placed into a cell appear in Organize Cells. Assign the remaining records to cells (already-assigned records stay as they are, and the approved status is not reverted). Once every record is assigned, the submission drops off the list. New submissions are blocked until this is done.

Related: How do I organize and assign SLF cells? · Why is Review & Submit disabled?

Search terms: approved unassigned, approved submission, unassigned waste, blocked new, still need cells, cannot submit new, organize past.

## Baseline data

### How do I update baseline data?

Baseline data locks after your first submission. Use Request Update on the Baseline tab; an admin reviews and approves or rejects it. Track the request under My Requests.

Related: How do I edit a submitted entry? · How do I read Submission History and statuses?

Search terms: update baseline, baseline data, baseline locked, request update, change baseline, edit baseline, locked, my requests.

## Submission statuses

### How do I read Submission History and statuses?

Pending = awaiting admin review. Acknowledged/Approved = accepted (may still need cells organized). Revert Requested / Reverted = sent back for correction. Rejected = not accepted and locked. Use History to see each record's status and cell-placement progress. VERA reports what each status means but cannot confirm the live status of your specific record — check Submission History for that.

Related: How do I edit a submitted entry? · How do I organize and assign SLF cells?

Search terms: status, statuses, history, pending, acknowledged, approved, rejected, reverted, revert requested, submission history, track, what does status mean.

## Errors and validation messages

### Common validation errors and how to fix them

“Disposal Cell required” — pick a cell for the entry. “Unit must be <baseline>” — every entry uses your declared baseline unit. “Capacity exceeds +10%” — the entered capacity is too high versus the registered vehicle. “Vehicle Capacity required” — fill capacity on Accredited Haulers. “Organize past submissions first” — complete Organize Cells before submitting.

Related: Why is Review & Submit disabled? · Is Vehicle Capacity required? · How do I organize and assign SLF cells?

Search terms: error, errors, validation, invalid, fix, cannot proceed, warning, disposal cell required, unit must be, capacity exceeds, vehicle capacity required, organize past submissions, red, message.

### What units does the portal use, and how are tons and m³ related?

The portal works in two volume units: tons and m³ (cubic meters). Every entry must use your SLF's declared baseline unit — that is why you may see “Unit must be <baseline>”. If you need to convert between them the system uses a fixed factor: m³ = tons ÷ 0.50, and tons = m³ × 0.50. You do not convert by hand — enter the value in your declared unit and the system stores your original value and shows the converted figure where needed, so your number is never altered. If your declared unit looks wrong, ask an admin to update it with Set Field Units; a value with no unit cannot be counted and will be flagged.

Related: Common validation errors and how to fix them · How do I update baseline data? · Is Vehicle Capacity required?

Search terms: unit, units, tons, ton, tonnes, m3, m³, cubic meter, cubic metre, convert, conversion, volume unit, which unit, unit must be, change unit.

### What unit is Truck Capacity in — kilograms, tons or m³? Do I use L × W × H?

Truck Capacity uses your SLF's declared baseline unit, like every other figure — you cannot mix units. If your baseline is in tons, enter the truck's rated load in tons: a weight in kilograms divided by 1,000 (5,000 kg = 5 tons). L × W × H gives cubic meters, so use it only if your baseline unit is m³. Changing the baseline unit itself would convert all your past records with a fixed density, so ask an admin before doing that. A capacity above 60 tons or 120 m³ is rejected as “not a realistic truck capacity” — that almost always means kilograms or litres were entered.

Related: What units does the portal use, and how are tons and m³ related? · Is Vehicle Capacity required? · Common validation errors and how to fix them

Search terms: truck capacity, vehicle capacity, volume capacity, capacity unit, kilogram, kilograms, kg, l x w x h, lxwxh, length width height, not a realistic truck capacity, unit of measurement.

### My submission failed or didn't save — what should I do?

First check Submission History — it reflects what the server actually saved, so if your entry is there it was recorded (even if the confirmation was slow). If it is not there, submit again: the portal uses an idempotency key, so a retry of the same submission will not create a duplicate. If it still fails, the error is recorded for the admin team automatically; open a support ticket here in VERA with the date and SLF so an admin can check. Do not keep re-clicking Submit — wait for the result or the error message.

Related: How do I read Submission History and statuses? · How do I edit a submitted entry? · Who do I contact for help?

Search terms: failed, failed submission, did not save, didn't save, not saved, disappeared, missing submission, lost, server error, submit failed, no confirmation, double submit, submitted twice, duplicate.

## Uploads

### What file formats can I upload?

The portal accepts Excel (.xlsx, .xls) and CSV files for bulk accredited-hauler and transport-entry uploads. Rows are validated on import; fix any flagged rows before adding them. Every uploaded disposal row must include a Truck Capacity greater than 0.

Related: How do I add and select accredited haulers? · Is Vehicle Capacity required? · Common validation errors and how to fix them · My system-generated disposal file is rejected — every row says the hauler is not assigned. Why?

Search terms: upload, file format, excel, xlsx, xls, csv, import, bulk upload, spreadsheet, attach file.

### My system-generated disposal file is rejected — every row says the hauler is not assigned. Why?

That is the usual symptom of a file exported from your own weighbridge or gate system rather than typed into the portal template. Those systems record ONE party per trip — whoever the ticket was issued to — and write that single value into both the Hauler and the Client column. The portal records a trip as Hauler → Client, so neither column matches your baseline as written and every row fails with the same message.

The upload preview now resolves this for you. When the file is uploaded it is checked against your accredited haulers and their clients, and a row is matched automatically when the answer is unambiguous — a combined "HAULER - CLIENT" value that can be split into a hauler and one of its own clients, or a client name served by exactly one of your accredited haulers. (A company that hauls its own waste needs nothing special: if it is on your baseline as a hauler listing itself as a client, the repeated name matches on its own.) Matched rows are tagged in the preview's Match column; hover the tag to see what the file said and what it was read as, and confirm it before you import.

Rows that still cannot be matched name a record your baseline does not have. The preview lists those names, and I list them grouped by hauler with the number of trips waiting on each. Add them under Baseline / Accredited Haulers — the hauler itself, or the client under its hauler — save the baseline update, then re-upload the same file unchanged.

Nothing is guessed: where two readings are equally possible the row is left blocked rather than attributed to the wrong hauler, because that would misstate that hauler's volumes and the served-LGU counts.

Related: What file formats can I upload? · What are Hauler Clients and where do they show? · Which of my haulers or clients are incomplete — missing an address, a province, or clients? · How do I add and select accredited haulers?

Search terms: system generated, system-generated, generated file, weighbridge, gate system, machine generated, export from our system, hauler is not assigned, not assigned under this slf, client is not assigned, every row fails, all rows rejected, upload rejected, same name, hauler and client the same, alignment, matched, does not match baseline.

### The upload says my client is not on the hauler, but I can see it there. What is a client name mismatch?

It means the baseline HAS that client, under a different spelling from the one in your file — for example "GREEN RESCUE - MUNICIPALITY OF PULILAN" stored against "GREEN RESCUE - MUNICIPALITY OF PULILAN, BULACAN" in the file. That is a different problem from a client the baseline is missing, and it has a different fix: adding it again would create a DUPLICATE that splits that client's disposal volumes across two records.

The upload preview detects this and offers you the choice, because only you know which spelling is right:

• **Use the stored name** — rewrites this file's rows to the name already on the baseline. Your baseline is not changed; only this import.
• **Rename it on the hauler** — corrects the client on the hauler, keeping its type, province and municipality. This is a baseline edit, so click Save Baseline Update afterwards.
• **They are different — add as a new client** — only if the two names really are two different clients.

One choice settles every row in the file carrying that hauler and client, so a name repeated on forty trips is one decision. Nothing is applied automatically: a candidate must be the other name plus a qualifier, or share every word with it, and even then it is only ever offered for you to accept — attributing a trip to the wrong LGU is exactly what an import must not do on a guess.

Related: My system-generated disposal file is rejected — every row says the hauler is not assigned. Why? · What do the Match and Validation columns in the upload preview mean? · What are Hauler Clients and where do they show?

Search terms: client name mismatch, mismatch, not one of its clients, i can see it there, client is not assigned, client not on hauler, spelled differently, different spelling, same client twice, duplicate client, rename client, use the stored name, closest match, did you mean.

### What do the Match and Validation columns in the upload preview mean?

The preview grid shows, for every row, what will be imported and what is stopping it.

• **Match** — how the row was resolved against your baseline. *Exact* means the file's hauler and client matched as written. *Matched* (gold) means the row was resolved for you — hover it to see exactly what the file said and what it was read as, and confirm before importing. *Name mismatch* means the baseline has that client under a different spelling, and the panel above the table offers the fix. *Not on baseline* means the record has to be encoded first.
• **Validation** — every problem with the row, one per line, in words: what is wrong and what to do about it. A row with issues cannot be imported until they are cleared.

Hauler and Client share one column because a trip is attributed through Hauler → Client and they are validated as a pair. Truck Capacity, Volume and Unit share one because the unit applies to both figures and the plausibility check needs all three together. Waste types carry the same colours used on the cell gauges — Residual green, Hazardous red, Treated Hazardous orange — and are chosen from a list, since only those three values can be stored.

Related: My system-generated disposal file is rejected — every row says the hauler is not assigned. Why? · What file formats can I upload? · Common validation errors and how to fix them

Search terms: match column, validation column, preview column, preview table, what does match mean, exact, matched, name mismatch, not on baseline, ambiguous, issues, preview, upload preview, waste type colour, waste type color, capacity volume column, hauler client column.

## Support

### I can't log in / I forgot my password — what do I do?

Use the “Forgot password” link on the portal login page — a reset link is sent to your registered email, so check spam if it does not arrive within a few minutes. If your email address has changed, or the account is locked or deactivated, only an EMB Region III admin can restore it: email eswmr3@emb.gov.ph with your facility name and the account's registered email. For security, nobody — including me — can retrieve or read your existing password; it can only be reset. Never share your password with anyone.

Related: Who do I contact for help?

Search terms: password, forgot password, reset password, change password, login, log in, sign in, cannot login, can't log in, locked out, locked, account, username, credentials, access, wrong password, invalid.

### Who do I contact for help?

Open a support ticket right here in VERA for portal, account, or submission concerns — use the “Open a support ticket” action below. You can also email eswmr3@emb.gov.ph. Track existing tickets under “My tickets”.

Related: How do I read Submission History and statuses?

Search terms: contact, help, support, ticket, email, who to contact, assistance, human, agent, report, problem.

## About VERA and the portal

### What can VERA help me with?

I'm VERA (Virtual Environmental Response Assistant), the SLF Portal assistant. I can explain portal features and workflows, guide you through forms, submissions, status tracking, cell organization, uploads, and common errors, and warn you about missing or risky inputs before you submit. I only cover the SLF Portal — for anything else, or to reach a person, open a support ticket.

Related: What information is required to submit? · How do I submit disposal data? · Who do I contact for help?

Search terms: what can you do, who are you, vera, help me, capabilities, assistant, what is vera, how can you help.

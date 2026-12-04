// Waste in Cell editing on the SLF Data Table → Edit → Cell Infrastructure.
//
// Waste in Cell is DERIVED (baseline + approved submissions). Editing it never
// stores a hand-typed override: on Save the server re-encodes the cell's
// BASELINE share so the formula produces the figure typed
// (POST /slf-facilities/:id/waste-in-cell, server/utils/wasteInCellEdit.js).
// This module holds the two explanations the admin sees — before editing, and
// the server's dry-run preview before saving — and the change detection.
import { convertVolume, resolveCellUnit } from "./helpers.jsx";

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const fmt = (value) =>
  Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });
const round3 = (value) => Math.round(Number(value || 0) * 1000) / 1000;

/** The stored per-cell split, in the unit the form edits in. */
export function cellFillSplit(record, index, unit) {
  const storedUnit = resolveCellUnit(record, index, "fill");
  const inUnit = (v) => convertVolume(Number(v || 0), storedUnit, unit) ?? Number(v || 0);
  return {
    baseline: round3(inUnit(record?.cellFillBaselineValues?.[index])),
    submitted: round3(inUnit(record?.cellFillSubmittedValues?.[index])),
    effective: round3(inUnit(record?.cellFillValues?.[index])),
  };
}

/** Shown when the admin first tries to edit a Waste in Cell field. */
export function wasteInCellExplanationHtml({ record, index, unit, cellName }) {
  const split = cellFillSplit(record, index, unit);
  return `
    <div style="text-align:left;font-size:13px;line-height:1.6">
      <p style="margin:0 0 8px">
        <b>Waste in Cell is calculated, not typed:</b><br/>
        Baseline share <b>${fmt(split.baseline)}</b> + Approved submissions <b>${fmt(split.submitted)}</b>
        = <b>${fmt(split.effective)} ${esc(unit)}</b> for <b>${esc(cellName)}</b>.
      </p>
      <p style="margin:0 0 8px">
        If you change it, nothing is stored as a separate figure. On <b>Save</b>, the system
        <b>re-encodes this cell's baseline volume</b> so the formula gives the number you type.
        Approved submissions are never changed, so the lowest you can enter is
        <b>${fmt(split.submitted)} ${esc(unit)}</b>.
      </p>
      <div style="margin:0 0 4px"><b>Data that will be affected:</b></div>
      <ul style="padding-left:18px;margin:0 0 8px">
        <li><b>The SLF's baseline:</b> this cell's Active/Closed cell entry, shown in Baseline Data and in the portal user's Baseline tab.</li>
        <li><b>This cell's figures:</b> Waste in Cell, fill %, remaining capacity and gauges (SLF Dashboard, Cell Infrastructure, Facility Details, portal dashboard). The portal's capacity check uses the new figure too.</li>
        <li><b>Facility totals:</b> waste received, baseline total, and the reports and exports built from them.</li>
        <li><b>Possibly other cells:</b> a changed baseline can change which older submissions count, because submissions disposed before the baseline was encoded are left out. If that happens, the preview lists every cell that moves.</li>
        <li>The portal user is notified, and the change is recorded in Baseline History and the App Logs.</li>
      </ul>
      <p style="margin:0;color:#8c8c8c">You will see an exact before/after preview from the server before anything is saved.</p>
    </div>`;
}

/**
 * Cells whose Waste in Cell the admin changed in the form, compared with the
 * figure the form was opened with (same conversion as openEdit).
 */
export function collectWasteInCellEdits({ record, formValues = [], unit }) {
  if (!record?._id) return [];
  const edits = [];
  (formValues || []).forEach((value, index) => {
    if (value === null || value === undefined || value === "") return;
    const original = cellFillSplit(record, index, unit).effective;
    if (Math.abs(Number(value) - original) > 0.0005) {
      edits.push({ index, value: round3(value), unit, original });
    }
  });
  return edits;
}

/** The server's dry-run plan, rendered for the save confirmation. */
export function wasteInCellPreviewHtml(plan) {
  const unit = esc(plan?.unit || "");
  const requested = (plan?.cells || []).filter((c) => c.requested);
  const side = plan?.sideEffectCells || [];
  const row = (c) => `
    <tr>
      <td style="padding:3px 6px">${esc(c.cellName)}</td>
      <td style="padding:3px 6px;text-align:right">${fmt(c.before)}</td>
      <td style="padding:3px 6px;text-align:right"><b>${fmt(c.after)}</b></td>
      <td style="padding:3px 6px;text-align:right;color:#8c8c8c">${fmt(c.baselineBefore)} → ${fmt(c.baselineAfter)}</td>
      <td style="padding:3px 6px;text-align:right;color:#8c8c8c">${fmt(c.submittedBefore)} → ${fmt(c.submittedAfter)}</td>
    </tr>`;
  const table = (list) => `
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin:4px 0 10px">
      <thead><tr style="background:rgba(0,0,0,0.04)">
        <th style="padding:3px 6px;text-align:left">Cell</th>
        <th style="padding:3px 6px;text-align:right">Now</th>
        <th style="padding:3px 6px;text-align:right">After</th>
        <th style="padding:3px 6px;text-align:right">Baseline share</th>
        <th style="padding:3px 6px;text-align:right">Approved subm.</th>
      </tr></thead>
      <tbody>${list.map(row).join("")}</tbody>
    </table>`;
  const changes = (plan?.baselineChanges || [])
    .map((c) =>
      c.created
        ? `<li>New ${esc(c.list.toLowerCase().replace(/ies$/, "y"))} for <b>${esc(c.cellName)}</b>: ${fmt(c.to)} ${esc(c.unit)}</li>`
        : `<li>${esc(c.list)} → <b>${esc(c.cellName)}</b>: ${fmt(c.from)} → <b>${fmt(c.to)}</b> ${esc(c.unit)}</li>`,
    )
    .join("");
  const excludedNote =
    plan?.excludedAfter !== plan?.excludedBefore
      ? `<p style="margin:0 0 8px;color:#d46b08">Older submissions left out by the pre-baseline rule: ${fmt(plan.excludedBefore)} now, <b>${fmt(plan.excludedAfter)}</b> after this change.</p>`
      : "";
  return `
    <div style="text-align:left;font-size:13px;line-height:1.55">
      <div><b>Waste in Cell (${unit})</b></div>
      ${table(requested)}
      ${side.length ? `<div style="color:#d46b08"><b>Other cells that will also change</b></div>${table(side)}` : ""}
      <div><b>Baseline rows that will be re-encoded</b> (${fmt(plan?.baselineRecords)} baseline record${plan?.baselineRecords === 1 ? "" : "s"})</div>
      <ul style="padding-left:18px;margin:2px 0 8px">${changes || "<li>None</li>"}</ul>
      ${excludedNote}
      <p style="margin:0 0 4px">Facility total: ${fmt(plan?.totalBefore)} → <b>${fmt(plan?.totalAfter)}</b> ${unit}</p>
      <p style="margin:0;color:#8c8c8c">
        ${plan?.portalUserCount ? `${fmt(plan.portalUserCount)} portal user${plan.portalUserCount === 1 ? "" : "s"} will be notified, and their Baseline tab and dashboard will refresh.` : "No portal user is linked to this SLF."}
        Approved submissions are not changed.
      </p>
    </div>`;
}

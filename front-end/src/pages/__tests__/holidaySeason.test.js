import { test } from "node:test";
import assert from "node:assert/strict";
import { isHolidaySeason, holidayDecorEnabled } from "../../components/holiday/holidaySeason.js";

test("season runs Dec 1 through Jan 6, Philippine time", () => {
  // 2026-11-30 15:59 UTC is Nov 30, 23:59 in Manila: not yet.
  assert.equal(isHolidaySeason(new Date("2026-11-30T15:59:00Z")), false);
  // 2026-11-30 16:00 UTC is Dec 1, 00:00 in Manila: starts.
  assert.equal(isHolidaySeason(new Date("2026-11-30T16:00:00Z")), true);
  assert.equal(isHolidaySeason(new Date("2026-12-25T04:00:00Z")), true);
  assert.equal(isHolidaySeason(new Date("2027-01-06T15:59:00Z")), true);
  // Jan 7, 00:00 in Manila: over.
  assert.equal(isHolidaySeason(new Date("2027-01-06T16:00:00Z")), false);
  assert.equal(isHolidaySeason(new Date("2027-06-15T04:00:00Z")), false);
});

test("decorations are on unless the admin turned them off", () => {
  assert.equal(holidayDecorEnabled(null), true);
  assert.equal(holidayDecorEnabled({}), true);
  assert.equal(holidayDecorEnabled({ holidayDecorEnabled: true }), true);
  assert.equal(holidayDecorEnabled({ holidayDecorEnabled: false }), false);
});

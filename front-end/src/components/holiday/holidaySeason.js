// When the Christmas decorations show. Pure, so it can be unit tested.
//
// Season: December 1 through January 6 (Three Kings), in Philippine time like
// every other "today" in this app. The admin switch in Settings → Theme &
// Appearance (AppSettings.holidayDecorEnabled) can turn it off; a missing value
// (settings not loaded yet, or an older document) counts as on.

const MANILA_MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  month: "numeric",
  day: "numeric",
});

export function isHolidaySeason(date = new Date()) {
  let month = 0;
  let day = 0;
  for (const part of MANILA_MONTH_DAY.formatToParts(date)) {
    if (part.type === "month") month = Number(part.value);
    if (part.type === "day") day = Number(part.value);
  }
  return month === 12 || (month === 1 && day <= 6);
}

export function holidayDecorEnabled(settings) {
  return settings?.holidayDecorEnabled !== false;
}

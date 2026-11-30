import { useEffect, useState } from "react";
import api from "../../api";
import { holidayDecorEnabled } from "./holidaySeason";

// The admin's on/off switch, read from the public settings endpoint for pages
// that don't load settings themselves (the sign-in pages). Fetched once per
// page load and shared. Starts as "off" so a switched-off season never flashes
// the decorations while the request is in flight.
let settingPromise = null;

export function useHolidayDecorSetting() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!settingPromise) {
      settingPromise = api
        .get("/settings/app")
        .then(({ data }) => holidayDecorEnabled(data))
        .catch(() => true);
    }
    settingPromise.then((value) => {
      if (alive) setEnabled(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  return enabled;
}

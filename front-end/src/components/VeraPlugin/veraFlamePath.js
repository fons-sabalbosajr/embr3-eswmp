/*
 * The VERA flame as vector outlines, traced from src/assets/VERALOGO.png into a 100×100 box
 * centred on (50, 50): main tip top-centre, a second tip on the right, round base.
 * Used by VERA's bot avatar (VeraBot.jsx). Copied from VERA's front-end/src/components/brand/flamePath.js.
 */
export const VERA_FLAME_PATH =
  "M46 9.6C47.3 7.6 48.8 8 49.8 9.8C55 18 59.5 30 59.3 48.4C64.5 46.5 68.5 42 70.3 37.2C71 35.6 72.6 35.4 73.6 36.9" +
  "C78 44 80.5 53 80.5 63.5C80.5 80 67 92 50 92C33 92 19.5 79.5 19.5 63C19.5 49 24 38 31 29C37.5 21 43.5 16 46 9.6Z";

/** The ring "hole" near the base, with the logo's small dot biting into its top (same box). */
export const VERA_FLAME_HOLE = "M55.18 65.55A11 11 0 1 1 45.82 65.55A4.8 4.8 0 0 0 55.18 65.55Z";

/** Logo gradient stops (cyan → teal → green), top-left to bottom-right. */
export const VERA_FLAME_STOPS = [["0", "#00E5FF"], ["0.5", "#14C6C0"], ["1", "#6FE04A"]];

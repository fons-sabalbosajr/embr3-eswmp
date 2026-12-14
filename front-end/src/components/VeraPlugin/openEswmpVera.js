/*!
 * ESWMP ↔ VERA plugin · open VERA from anywhere in ESWMP · plugin v1.4.0
 * Copied into embr3-eswmp by integrations/vera-plugin/install.mjs (VERA repo). Edit it there.
 *
 *   import { openEswmpVera } from "…/components/VeraPlugin/openEswmpVera.js";
 *   <Button onClick={openEswmpVera}>Ask VERA</Button>
 *
 * Opens the central VERA's panel, waiting up to 3 seconds while her script is still loading. Does
 * nothing on a page where VERA isn't mounted (EswmpVera off, or no chat key). The widget can't be handed
 * a question, so a button that used to pre-fill one only opens VERA now.
 *
 * Don't dispatch window "vera:open" to open her: that is the event VERA's widget sends when her panel
 * HAS opened (onVeraOpenChange in vera-plugin/veraPlugin.js listens for it).
 */
export function openEswmpVera(tries = 0) {
  if (typeof window === "undefined") return;
  // Also used directly as an onClick handler, which passes the click event here.
  const n = Number.isInteger(tries) ? tries : 0;
  if (window.VERA?.open) window.VERA.open();
  else if (document.getElementById("vera-plugin-widget") && n < 30) setTimeout(() => openEswmpVera(n + 1), 100);
}

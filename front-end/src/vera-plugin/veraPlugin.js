/*!
 * VERA plugin, browser part · v1.4.0
 * Copy this file unchanged from the VERA repo (integrations/vera-plugin/client/). Works in any
 * front-end; React apps use VeraPlugin.jsx next to it.
 *
 *   import { mountVera, unmountVera } from "./vera-plugin/veraPlugin.js";
 *   mountVera({ system: "dtrms", key: "vk_dtrms_…", user: currentUser.id,
 *               fetchToken: () => api.get("/vera/token").then((r) => r.data.token),
 *               theme: { mode: "light", accent: "#1677ff" } });
 *   unmountVera();   // on sign-out
 *
 * It loads VERA's widget script once, hands it a fresh signed-in token for each chat session
 * (fetchToken), clears the conversation when another user signs in, applies the system's look,
 * and removes the widget on unmountVera(). Nothing is stored in the page's localStorage or cookies.
 */
export const VERA_PLUGIN_VERSION = "1.3.0";

// The widget is served by VERA on the same domain as the systems (embr3-onlinesystems.cloud).
export const VERA_WIDGET_SRC = "/vera-api/chat/widget.js";

const SCRIPT_ID = "vera-plugin-widget";
let current = null; // { id, system, key, src, user, ui, theme }
let seq = 0;

/**
 * Show VERA in this system.
 * { system, key, fetchToken?, user?, src?, position?, open?, launcher?, sources?, starters?, theme? }
 *   system      the system's id in VERA (e.g. "dtrms")
 *   key         its public chat key from VERA → VERA Chat Gateway (not a secret; it is in the page)
 *   fetchToken  async () => "<token from the system's /api/vera-plugin/token>" ("Signed" mode); omit for public pages
 *   user        the signed-in user's id; a different id clears the previous user's conversation
 *   src         widget address (default /vera-api/chat/widget.js on this domain)
 *   position    "left" | "right" · open: true opens the chat on load
 *   launcher    "none": no round VERA button; the system draws its own and calls openVera()
 *   sources     false: no source chips or [n] markers, and VERA doesn't cite
 *   starters    up to 4 suggested questions under the greeting
 *   theme       { mode: "light"|"dark"|"auto", accent, header, headerInk, font, surface, ink, muted,
 *               line, soft, width }: the system's look; changing it later restyles the open widget
 */
export function mountVera({ system, key, fetchToken, user = "", src = VERA_WIDGET_SRC, position, open = false, launcher, sources = true, starters, theme } = {}) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!system || !key) { console.warn("[vera-plugin] system and key are required"); return; }

  // A signed-in page that can't get its token would quietly chat as a guest, so say why in the
  // console and try once more before giving up.
  const getToken = typeof fetchToken === "function"
    ? async () => {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const t = String((await fetchToken()) || "");
            if (t) return t;
            console.warn("[vera-plugin] the sign-in token came back empty; VERA will answer as a guest.");
          } catch (err) {
            const status = err?.response?.status;
            console.warn(`[vera-plugin] couldn't get the sign-in token${status ? ` (HTTP ${status})` : ""}:`, err?.response?.data?.message || err?.message || err);
          }
          if (attempt === 1) await new Promise((r) => setTimeout(r, 700));
        }
        return "";
      }
    : undefined;
  // Set (or clear, on public pages) the widget's token source. It must be set AFTER unmountVera()
  // below, which removes it: before 1.1.1 a fresh mount lost it and every signed-in user chatted as a guest.
  const setTokenSource = () => {
    if (getToken) window.veraGetUserToken = getToken;
    else delete window.veraGetUserToken;
  };

  const userId = String(user || "");
  // launcher, sources and starters are read when the widget loads: a change reloads it.
  const ui = JSON.stringify({ launcher: launcher || "", sources: sources !== false, starters: (starters || []).slice(0, 4), position: position || "" });
  if (current && current.system === system && current.key === key && current.src === src && current.ui === ui) {
    setTokenSource();
    if (current.user !== userId) {
      current.user = userId;
      if (window.VERA && typeof window.VERA.reset === "function") window.VERA.reset();
    }
    if (theme && JSON.stringify(theme) !== JSON.stringify(current.theme)) {
      current.theme = theme;
      applyTheme(theme);
    }
    return;
  }

  unmountVera();
  setTokenSource();
  const id = ++seq;
  const s = document.createElement("script");
  s.id = SCRIPT_ID;
  s.src = src;
  s.defer = true;
  s.dataset.system = system;
  s.dataset.key = key;
  if (position) s.dataset.position = position;
  if (open) s.dataset.open = "true";
  if (launcher === "none") s.dataset.launcher = "none";
  if (sources === false) s.dataset.sources = "off";
  if (starters?.length) s.dataset.starters = starters.slice(0, 4).join("|");
  if (theme?.mode) s.dataset.theme = theme.mode;
  // If unmountVera() ran while the script was still loading, take the widget down again;
  // otherwise apply the latest theme (it may have changed while the script loaded).
  s.onload = () => {
    if (!current || current.id !== id) destroyWidget();
    else if (current.theme) applyTheme(current.theme);
  };
  s.onerror = () => console.warn("[vera-plugin] couldn't load VERA from", src);
  current = { id, system, key, src, user: userId, ui, theme };
  document.body.appendChild(s);
}

/** Remove VERA from the page (sign-out, or pages where it shouldn't show). */
export function unmountVera() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  current = null;
  destroyWidget();
  const s = document.getElementById(SCRIPT_ID);
  if (s) s.remove();
  delete window.veraGetUserToken;
}

/** Forget the conversation without removing the widget. */
export function resetVera() {
  if (typeof window !== "undefined" && window.VERA && typeof window.VERA.reset === "function") window.VERA.reset();
}

/** Open, close or toggle the chat panel (for a launcher the system draws itself). */
export function openVera() { if (typeof window !== "undefined") window.VERA?.open?.(); }
export function closeVera() { if (typeof window !== "undefined") window.VERA?.close?.(); }
export function toggleVera() { if (typeof window !== "undefined") window.VERA?.toggle?.(); }

/** Call back with true / false when the chat panel opens or closes. Returns the unsubscribe function. */
export function onVeraOpenChange(cb) {
  if (typeof window === "undefined") return () => {};
  const on = () => cb(true), off = () => cb(false);
  window.addEventListener("vera:open", on);
  window.addEventListener("vera:close", off);
  return () => { window.removeEventListener("vera:open", on); window.removeEventListener("vera:close", off); };
}

function applyTheme(theme) {
  if (window.VERA && typeof window.VERA.setTheme === "function") window.VERA.setTheme(theme);
}

function destroyWidget() {
  if (window.VERA && typeof window.VERA.destroy === "function") window.VERA.destroy();
}

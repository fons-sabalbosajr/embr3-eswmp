/*!
 * VERA plugin, React wrapper · v1.4.0
 * Copy this file unchanged from the VERA repo (integrations/vera-plugin/client/), next to veraPlugin.js.
 *
 *   <VeraPlugin
 *     system="dtrms"
 *     chatKey={import.meta.env.VITE_VERA_CHAT_KEY}
 *     userId={user?._id}
 *     enabled={!!user}
 *     fetchToken={() => api.get("/vera/token").then((r) => r.data.token)}
 *     theme={{ mode: "light", accent: "#1677ff" }}
 *   />
 *
 * Render it once, in the layout every signed-in page shares. It shows VERA while `enabled` is true,
 * clears the conversation when `userId` changes, restyles VERA when `theme` changes, and removes VERA
 * when it unmounts or `enabled` turns false (sign-out). Leave `fetchToken` out on public pages.
 * Optional: launcher="none" (draw your own button, call openVera()), sources={false}, starters={[…]}.
 */
import { useEffect, useRef } from "react";
import { mountVera, unmountVera, VERA_WIDGET_SRC } from "./veraPlugin.js";

export default function VeraPlugin({ system, chatKey, fetchToken, userId = "", enabled = true, src = VERA_WIDGET_SRC, position, open = false, launcher, sources = true, starters, theme }) {
  // Keep the latest fetchToken without re-mounting the widget on every render.
  const tokenRef = useRef(fetchToken);
  useEffect(() => { tokenRef.current = fetchToken; }, [fetchToken]);
  const signed = typeof fetchToken === "function";
  // Compare by value: a theme or starters object rebuilt on every render must not reload VERA.
  const themeKey = theme ? JSON.stringify(theme) : "";
  const startersKey = starters ? JSON.stringify(starters) : "";

  useEffect(() => {
    if (!enabled || !system || !chatKey) { unmountVera(); return; }
    mountVera({
      system, key: chatKey, src, position, open, user: userId || "", launcher, sources,
      starters: startersKey ? JSON.parse(startersKey) : undefined,
      theme: themeKey ? JSON.parse(themeKey) : undefined,
      fetchToken: signed ? () => (typeof tokenRef.current === "function" ? tokenRef.current() : "") : undefined,
    });
  }, [enabled, system, chatKey, userId, src, position, open, launcher, sources, startersKey, themeKey, signed]);

  useEffect(() => () => unmountVera(), []);
  return null;
}

/*!
 * ESWMP ↔ VERA plugin mount · plugin v1.4.0
 * Copied into embr3-eswmp by integrations/vera-plugin/install.mjs (VERA repo). Edit it there.
 *
 * Replaces ESWMP's built-in VERA chat (SLFPortal/Vera/VeraChat.jsx and components/VeraAuthAssistant.jsx):
 *   <EswmpVera variant="portal" userId={portalUser?._id} />          SLF Portal (signed in)
 *   <EswmpVera variant="admin" userId={user?._id} theme="dark" />     admin app (signed in)
 *   <EswmpVera variant="public" side="portal" />                     sign-in, sign-up, recovery pages (guest)
 * The central VERA (embr3-onlinesystems.cloud) answers; ESWMP keeps no chat AI of its own. Signed-in pages
 * send who the user is through GET /api/vera-plugin/token (server/routes/veraPluginRoutes.js), so VERA
 * answers at that user's level. Public pages are guests: library answers only, and they show VERA only
 * while that side's "VERA on the sign-in pages" switch is on (GET /api/vera-plugin/public-config).
 *
 * ESWMP's look: the "Ask VERA" pill inside a border beam (eswmpVera.css), as the built-in chat had, with
 * VERA's bot avatar (VeraBot.jsx); it opens VERA's panel and hides while the panel is open. The panel takes
 * ESWMP's antd colours and light/dark mode. Other code opens VERA with openEswmpVera() (openEswmpVera.js).
 *
 * front-end/.env.production:
 *   VITE_VERA_CHAT_KEY=vk_eswmp_…      public chat key from VERA → VERA Chat Gateway → ESWMP (empty: no VERA)
 * front-end/.env (local development only, a VERA running on your PC):
 *   VITE_VERA_WIDGET_SRC=http://localhost:5000/api/chat/widget.js
 */
import { useEffect, useRef, useState } from "react";
import { theme as antdTheme } from "antd";
import { BorderBeam } from "border-beam";
import api from "../../api";
import VeraPlugin from "../../vera-plugin/VeraPlugin.jsx";
import { onVeraOpenChange } from "../../vera-plugin/veraPlugin.js";
import VeraBot from "./VeraBot.jsx";
import { openEswmpVera } from "./openEswmpVera.js";
import "./eswmpVera.css";

const fetchVeraToken = () => api.get("/vera-plugin/token").then((r) => r.data?.token || "");

const STARTERS = {
  portal: [
    "What information is required to submit?",
    "Why is Review & Submit disabled?",
    "How do I add and select accredited haulers?",
    "How do I edit a submitted entry?",
  ],
  admin: [
    "How do I approve or acknowledge a disposal submission?",
    "What do the submission statuses mean?",
    "Where can I generate a report?",
    "Where do portal users' support tickets appear?",
  ],
  public: [
    "I forgot my password. How do I reset it?",
    "The reset code never arrived. What now?",
    "How do I register for an SLF Portal account?",
    "My account is still pending approval",
  ],
};
const SUBS = { portal: "Your SLF Portal assistant", admin: "Your ESWMP assistant", public: "Sign-in & account help" };

// One request per page load for the sign-in pages' switches.
let publicConfig = null;
const loadPublicConfig = () => {
  publicConfig ||= api
    .get("/vera-plugin/public-config")
    .then((r) => r.data || {})
    .catch(() => ({ adminLogin: true, portalLogin: true }));
  return publicConfig;
};

function usePublicSideOn(isPublic, side) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!isPublic) return undefined;
    let live = true;
    loadPublicConfig().then((c) => {
      if (live) setOn(side === "admin" ? c.adminLogin !== false : c.portalLogin !== false);
    });
    return () => {
      live = false;
    };
  }, [isPublic, side]);
  return isPublic ? on : true;
}

/**
 * The launcher: ESWMP's "Ask VERA" pill with VERA's bot avatar (her face, as in her chat panel), hidden
 * while VERA's panel is open. She winks when the button appears, smiles on hover and after the panel
 * closes, then settles.
 */
function Launcher({ mode, accent, sub, isPublic }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [greet, setGreet] = useState("wink");
  const seen = useRef(false);
  useEffect(() => onVeraOpenChange(setOpen), []);
  useEffect(() => {
    if (open) return undefined;
    setGreet(seen.current ? "happy" : "wink");
    seen.current = true;
    const t = setTimeout(() => setGreet("neutral"), 2200);
    return () => clearTimeout(t);
  }, [open]);
  if (open) return null;
  return (
    <div className={`eswmp-vera${isPublic ? " eswmp-vera--public" : ""}`} data-theme={mode} style={{ "--ev-accent": accent }}>
      <BorderBeam className="eswmp-vera__dock" size="sm" colorVariant="ocean" theme={mode} duration={2.6}>
        <button
          type="button"
          className="eswmp-vera__launcher"
          aria-label="Open VERA, the Virtual Environmental Response Assistant"
          onClick={() => openEswmpVera()}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
        >
          <VeraBot size={38} mood={hover ? "happy" : greet} theme={mode} label="VERA" />
          <span className="eswmp-vera__text">
            <span className="eswmp-vera__label">Ask VERA</span>
            <span className="eswmp-vera__sub">{sub}</span>
          </span>
        </button>
      </BorderBeam>
    </div>
  );
}

export default function EswmpVera({ variant = "portal", userId = "", side = "portal", theme = "light" }) {
  const { token } = antdTheme.useToken();
  const isPublic = variant === "public";
  const sideOn = usePublicSideOn(isPublic, side);
  const chatKey = import.meta.env.VITE_VERA_CHAT_KEY;
  const id = isPublic ? "" : String(userId || "");
  const enabled = Boolean(chatKey) && sideOn && (isPublic || Boolean(id));
  const mode = theme === "dark" ? "dark" : "light";
  const kind = STARTERS[variant] ? variant : "portal";
  return (
    <>
      <VeraPlugin
        system="eswmp"
        chatKey={chatKey}
        src={import.meta.env.VITE_VERA_WIDGET_SRC || undefined}
        userId={id}
        enabled={enabled}
        fetchToken={isPublic ? undefined : fetchVeraToken}
        launcher="none"
        sources={false}
        starters={STARTERS[kind]}
        theme={{
          mode,
          accent: token.colorPrimary,
          header: token.colorPrimary,
          headerInk: "#ffffff",
          font: token.fontFamily,
          surface: token.colorBgContainer,
          ink: token.colorText,
          muted: token.colorTextSecondary,
          line: token.colorBorderSecondary,
          soft: token.colorBgLayout,
          width: "400px",
        }}
      />
      {enabled && <Launcher mode={mode} accent={token.colorPrimary} sub={SUBS[kind]} isPublic={isPublic} />}
    </>
  );
}

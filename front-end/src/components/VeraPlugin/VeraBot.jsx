/*!
 * ESWMP ↔ VERA plugin · VERA's bot avatar · plugin v1.4.0
 * Copied into embr3-eswmp by integrations/vera-plugin/install.mjs (VERA repo). Edit it there.
 *
 * VERA's face, as in her chat panel: the VERA flame as a glossy toy with an expressive face. The same
 * shapes and moods as VERA's brand/VeraBot.jsx (and DTRMS's port), animated with CSS only, because ESWMP
 * has no framer-motion: shapes ease between moods where the browser can transition SVG paths
 * (Chrome, Edge, Firefox) and switch at once elsewhere.
 *
 *   <VeraBot size={40} mood="happy" theme="dark" />
 *   moods: neutral · happy · excited · love · wink · shy · listening · thinking · surprised · sad · angry
 *          · sleepy · closed
 *
 * Interactive (default on): her eyes follow the pointer, she dozes after 30 s without activity and wakes
 * up surprised when the pointer moves again. Blinks every few seconds. Honours reduced motion.
 */
import { useEffect, useId, useRef, useState } from "react";
import { VERA_FLAME_PATH } from "./veraFlamePath.js";
import "./verabot.css";

const EL = { x: 39, y: 59 }, ER = { x: 61, y: 59 }; // eye centres
const MOUTH = { x: 50, y: 72 };
// Eyes: half-width, top/bottom bulge, outer-corner drop. Mouth: half-width, upper/lower lip bulge, x shift.
const FACES = {
  neutral: { eye: [4.6, 6.4, 6.4, 0], mouth: [5, 2, 3.6, 0], brow: 0 },
  happy: { eye: [5, 5.6, -3.2, 0], mouth: [6.6, 1.2, 9, 0], brow: 0, cheeks: 0.5 },
  excited: { eye: [5.2, 6, -3.4, 0], mouth: [7.6, -0.4, 11.5, 0], brow: 0, cheeks: 0.65, sparkle: 1 },
  love: { eye: [4.6, 6.4, 6.4, 0], mouth: [6, 1.2, 8, 0], brow: 0, cheeks: 0.7, hearts: 1 },
  wink: { eye: [4.6, 6.4, 6.4, 0], eyeR: [5, 5.6, -3.2, 0], mouth: [6, 1, 6.5, 1.2], brow: 0, cheeks: 0.35 },
  shy: { eye: [4.6, 4.8, -2.6, 0], mouth: [3.4, 1.4, 3, -0.5], brow: 0, cheeks: 0.85, look: [-2.6, 1.6] },
  listening: { eye: [5, 7, 7, 0], mouth: [3, -1.6, 2.6, 0], brow: 0.5, browShape: [-1.4, -0.4] },
  thinking: { eye: [4.4, 6, 5.6, 0], mouth: [3.6, 0.6, 2.2, 3.2], brow: 1, browShape: [-2, 0.6], browR: [0.8, 0.8], look: [2.4, -2.6], dots: 1 },
  surprised: { eye: [5.8, 8.2, 8.2, 0], mouth: [3.4, -4.6, 4.6, 0], brow: 1, browShape: [-3.2, -2.6] },
  sad: { eye: [4.4, 5, 6, 2.4], mouth: [4.8, -3.4, -1.8, 0], brow: 1, browShape: [-2.6, 1.6], tear: 1, look: [0, 1.4] },
  angry: { eye: [4.6, 4, 6.2, -2.2], mouth: [4.6, -1.4, 0.4, 0], brow: 1, browShape: [2.4, -1.6] },
  sleepy: { eye: [4.6, -1.8, 3, 0], mouth: [2.4, -1.4, 2.2, 0], brow: 0, zzz: 1 },
  closed: { eye: [4.8, -1.2, 2.2, 0.6], mouth: [3.6, 1.2, 2.8, 0], brow: 0.35, browShape: [-0.6, 0.4], cheeks: 0.35 },
};
const K = 4 / 3; // cubic control factor for a half-ellipse
const f = (n) => n.toFixed(2);

/** Eye shape from a corner-to-corner top and bottom curve (same structure in every mood, so it can morph). */
function eyePath(c, [w, top, bot, drop], side) {
  const L = [c.x - w, c.y + (side < 0 ? drop : 0)], R = [c.x + w, c.y + (side > 0 ? drop : 0)];
  return `M${f(L[0])} ${f(L[1])}C${f(L[0])} ${f(L[1] - top * K)} ${f(R[0])} ${f(R[1] - top * K)} ${f(R[0])} ${f(R[1])}C${f(R[0])} ${f(R[1] + bot * K)} ${f(L[0])} ${f(L[1] + bot * K)} ${f(L[0])} ${f(L[1])}Z`;
}
function mouthPath([w, up, low, dx]) {
  const x = MOUTH.x + dx, y = MOUTH.y;
  return `M${f(x - w)} ${f(y)}C${f(x - w * 0.55)} ${f(y + up)} ${f(x + w * 0.55)} ${f(y + up)} ${f(x + w)} ${f(y)}C${f(x + w * 0.55)} ${f(y + low)} ${f(x - w * 0.55)} ${f(y + low)} ${f(x - w)} ${f(y)}Z`;
}
/** Brow over an eye: [inner end offset, outer end offset] (negative = up). */
function browPath(c, [inner, outer], side) {
  const by = c.y - 10.5, ix = c.x - side * 4.5, ox = c.x + side * 4.5;
  return `M${f(ox)} ${f(by + outer)}Q${f(c.x)} ${f(by - 1.6 + (inner + outer) / 2)} ${f(ix)} ${f(by + inner)}`;
}
const HEART = (c) => `M${c.x} ${c.y + 4.6}C${c.x - 7} ${c.y - 0.6} ${c.x - 4.6} ${c.y - 6.6} ${c.x} ${c.y - 3}C${c.x + 4.6} ${c.y - 6.6} ${c.x + 7} ${c.y - 0.6} ${c.x} ${c.y + 4.6}Z`;
const isOpen = (e) => e[1] + e[2] > 9; // an eye shows glints when it's open enough
// The path as an attribute (every browser) and as CSS `d` (browsers that can ease it between moods).
const shape = (d) => ({ d, style: { d: `path("${d}")` } });

function useReducedMotion() {
  const q = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const [reduce, setReduce] = useState(() => Boolean(q?.matches));
  useEffect(() => {
    if (!q) return undefined;
    const on = () => setReduce(q.matches);
    q.addEventListener?.("change", on);
    return () => q.removeEventListener?.("change", on);
  }, [q]);
  return reduce;
}

export default function VeraBot({ size = 40, mood: moodProp = "neutral", interactive = true, theme = "light", label = "VERA", className = "", style }) {
  const uid = "vb" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const reduce = useReducedMotion();
  const dark = theme === "dark";
  const ref = useRef(null);
  const [reaction, setReaction] = useState(null); // short-lived: surprised (woken)
  const [dozing, setDozing] = useState(false);
  const dozingRef = useRef(false);
  const [look, setLook] = useState([0, 0]);
  const [blink, setBlink] = useState(false);

  const mood = reaction || (dozing ? "sleepy" : FACES[moodProp] ? moodProp : "neutral");
  const F = FACES[mood];

  // Pointer: the eyes follow it; 30 s without activity → she dozes off, and wakes up surprised.
  useEffect(() => {
    if (!interactive) return undefined;
    let raf = 0, idle = 0, px = 0, py = 0, wake = 0;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => { dozingRef.current = true; setDozing(true); }, 30000); };
    const apply = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height * 0.55);
      const d = Math.hypot(dx, dy) || 1, reach = Math.min(1, d / (r.width * 2.5));
      setLook([(dx / d) * 2.6 * reach, (dy / d) * 2.2 * reach]);
    };
    const move = (e) => {
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
      if (dozingRef.current) {
        dozingRef.current = false;
        setDozing(false);
        setReaction("surprised");
        clearTimeout(wake);
        wake = setTimeout(() => setReaction(null), 900);
      }
      arm();
    };
    window.addEventListener("pointermove", move, { passive: true });
    arm();
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); clearTimeout(idle); clearTimeout(wake); };
  }, [interactive]);

  // Blink every few seconds.
  useEffect(() => {
    if (reduce) return undefined;
    let t, u;
    const loop = () => { t = setTimeout(() => { setBlink(true); u = setTimeout(() => setBlink(false), 130); loop(); }, 2400 + Math.random() * 3200); };
    loop();
    return () => { clearTimeout(t); clearTimeout(u); };
  }, [reduce]);

  const eyeL = F.eye, eyeR = F.eyeR || F.eye;
  const lk = F.look ? [F.look[0] + look[0] * 0.3, F.look[1] + look[1] * 0.3] : look;
  const tilt = mood === "thinking" ? 6 : mood === "sleepy" ? 8 : mood === "sad" ? -4 : mood === "shy" ? -6 : lk[0] * 1.2;
  const motion = mood === "excited" ? "hop" : mood === "surprised" ? "jump" : mood === "angry" ? "shake" : mood === "sleepy" ? "doze" : mood === "sad" ? "droop" : "bob";
  const ink = "#08262E";
  const flame = { d: VERA_FLAME_PATH, transform: "translate(50 92) scale(1.13 0.96) translate(-50 -92)" };

  return (
    <span
      ref={ref}
      className={`verabot${className ? ` ${className}` : ""}`}
      style={{ width: size, height: size, ...style }}
      role="img"
      aria-label={`${label}, ${mood}`}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} overflow="visible" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-body`} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" stopColor="#3FE9FF" />
            <stop offset="0.5" stopColor="#17CDBE" />
            <stop offset="1" stopColor="#62DC5E" />
          </linearGradient>
          <radialGradient id={`${uid}-gloss`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-shade`} cx="0.72" cy="0.82" r="0.6">
            <stop offset="0" stopColor="#0B5D57" stopOpacity="0.4" />
            <stop offset="1" stopColor="#0B5D57" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-mouth`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#062028" />
            <stop offset="1" stopColor="#174B57" />
          </linearGradient>
          {/* Plastic: the outline blurred into a height field, lit by a distant light (shade) and a point light (gloss). */}
          <filter id={`${uid}-plastic`} x="-15%" y="-15%" width="130%" height="130%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="4.2" result="h" />
            <feDiffuseLighting in="h" surfaceScale="4" diffuseConstant="1.08" lightingColor="#ffffff" result="d">
              <feDistantLight azimuth="235" elevation="58" />
            </feDiffuseLighting>
            <feComposite in="d" in2="SourceAlpha" operator="in" result="dIn" />
            <feBlend in="SourceGraphic" in2="dIn" mode="multiply" result="lit" />
            <feSpecularLighting in="h" surfaceScale="5" specularConstant="0.95" specularExponent="24" lightingColor="#ffffff" result="s">
              <fePointLight x="26" y="14" z="62" />
            </feSpecularLighting>
            <feComposite in="s" in2="SourceAlpha" operator="in" result="sIn" />
            <feComposite in="lit" in2="sIn" operator="arithmetic" k1="0" k2="1" k3="0.8" k4="0" />
          </filter>
          <clipPath id={`${uid}-clip`}>
            <path {...flame} />
          </clipPath>
        </defs>

        {dark && <circle cx="50" cy="62" r="40" fill={`url(#${uid}-gloss)`} opacity="0.18" />}
        <ellipse className={`verabot-ground verabot-ground--${motion}`} cx="50" cy="96" rx="23" ry="3.2" fill={dark ? "rgba(0,0,0,.45)" : "rgba(10,40,60,.18)"} />

        <g className={`verabot-body verabot-body--${motion}`}>
          <g className="verabot-tilt" style={{ transform: `rotate(${f(tilt)}deg)` }}>
            <g filter={`url(#${uid}-plastic)`}>
              <path {...flame} fill={`url(#${uid}-body)`} />
            </g>
            <g clipPath={`url(#${uid}-clip)`}>
              <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}-shade)`} />
              <ellipse cx="33" cy="44" rx="7.5" ry="13" transform="rotate(-24 33 44)" fill={`url(#${uid}-gloss)`} opacity="0.8" />
              <ellipse cx="29.5" cy="58" rx="2.2" ry="3.4" transform="rotate(-20 29.5 58)" fill="#fff" opacity="0.45" />
            </g>

            {/* face */}
            <g className="verabot-face" style={{ transform: `translate(${f(lk[0])}px, ${f(lk[1])}px)` }}>
              <ellipse className="verabot-fade" cx={EL.x - 5.5} cy={70} rx="4.4" ry="2.6" fill="#FF6F91" opacity={F.cheeks || 0} />
              <ellipse className="verabot-fade" cx={ER.x + 5.5} cy={70} rx="4.4" ry="2.6" fill="#FF6F91" opacity={F.cheeks || 0} />

              <g className={`verabot-eyes${blink && isOpen(eyeL) && !F.hearts ? " is-blink" : ""}`} opacity={F.hearts ? 0 : 1}>
                <path className="verabot-morph" {...shape(eyePath(EL, eyeL, -1))} fill={ink} />
                <path className="verabot-morph" {...shape(eyePath(ER, eyeR, 1))} fill={ink} />
                <g className="verabot-fade" opacity={isOpen(eyeL) ? 1 : 0}>
                  <circle cx={EL.x + 1.5} cy={EL.y - 2.6} r="1.7" fill="#fff" />
                  <circle cx={EL.x - 1.6} cy={EL.y + 2.4} r="0.75" fill="#fff" opacity="0.8" />
                </g>
                <g className="verabot-fade" opacity={isOpen(eyeR) ? 1 : 0}>
                  <circle cx={ER.x + 1.5} cy={ER.y - 2.6} r="1.7" fill="#fff" />
                  <circle cx={ER.x - 1.6} cy={ER.y + 2.4} r="0.75" fill="#fff" opacity="0.8" />
                </g>
              </g>
              {F.hearts && (
                <g className="verabot-hearts">
                  <path d={HEART(EL)} fill="#FF3D6E" />
                  <path d={HEART(ER)} fill="#FF3D6E" />
                </g>
              )}

              <path className="verabot-morph verabot-fade" {...shape(browPath(EL, F.browShape || [0, 0], -1))} fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" opacity={F.brow || 0} />
              <path className="verabot-morph verabot-fade" {...shape(browPath(ER, F.browR || F.browShape || [0, 0], 1))} fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" opacity={F.brow || 0} />

              <path className="verabot-morph" {...shape(mouthPath(F.mouth))} fill={`url(#${uid}-mouth)`} stroke={ink} strokeWidth="0.6" strokeLinejoin="round" />
            </g>
          </g>
        </g>

        {/* extras */}
        {F.tear && <path className="verabot-tear" d={`M${EL.x - 3} ${EL.y + 6}c-1.6 2.4-2.4 3.6-2.4 4.6a2.4 2.4 0 0 0 4.8 0c0-1-.8-2.2-2.4-4.6Z`} fill="#7FD8FF" stroke="#3BA9E0" strokeWidth="0.5" />}
        {F.zzz && (
          <g className="verabot-zzz" fill={dark ? "#C7F9FF" : "#0E5E6B"} fontFamily="sans-serif" fontWeight="800">
            <text x="74" y="30" fontSize="9">z</text>
            <text x="81" y="20" fontSize="12">z</text>
            <text x="89" y="8" fontSize="15">Z</text>
          </g>
        )}
        {F.sparkle && (
          <g className="verabot-sparkle" fill="#FFD84D">
            <path d="M14 26l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6Z" />
            <path d="M86 30l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2Z" />
            <path d="M80 8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z" />
          </g>
        )}
        {F.dots && (
          <g className="verabot-dots">
            <rect x="70" y="8" width="26" height="14" rx="7" fill={dark ? "rgba(255,255,255,.92)" : "#fff"} stroke="rgba(8,38,46,.18)" strokeWidth="0.8" />
            <circle cx="77" cy="15" r="1.8" fill={ink} /><circle cx="83" cy="15" r="1.8" fill={ink} /><circle cx="89" cy="15" r="1.8" fill={ink} />
          </g>
        )}
      </svg>
    </span>
  );
}

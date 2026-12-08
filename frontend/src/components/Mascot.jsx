import { useEffect, useRef, useState } from "react";

/**
 * Sek, the Sekku reviewer. Original character.
 * mood: happy | ok | worried | wow | reading | sleep
 * hide: covers the eyes (used while typing a password)
 */
export default function Mascot({ size = 220, mood = "happy", hide = false, look = true, bob = false, className = "" }) {
  const ref = useRef(null);
  const [eye, setEye] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!look) return undefined;
    let raf = 0;
    const onMove = (event) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const box = el.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const strength = Math.min(1, dist / 180);
        setEye({ x: (dx / dist) * 8 * strength, y: (dy / dist) * 7 * strength });
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [look]);

  const reading = mood === "reading";
  const closed = mood === "sleep";
  const pupil = reading ? { x: 5, y: 8 } : eye;

  const mouths = {
    happy: <path d="M80 152 Q100 176 120 152" />,
    ok: <path d="M84 158 Q100 168 116 158" />,
    worried: <path d="M84 168 Q100 150 116 168" />,
    sleep: <path d="M84 158 Q100 168 116 158" />,
  };

  return (
    <svg
      ref={ref}
      className={`mascot${bob ? " mascot-bob" : ""} ${className}`}
      width={size}
      height={size * 1.1}
      viewBox="0 0 200 220"
      role="img"
      aria-label="Sek, the Sekku mascot"
    >
      <g className="mascot-ink">
        {/* antenna */}
        <path d="M100 38 L100 16" fill="none" strokeWidth="5" strokeLinecap="round" />
        <circle cx="100" cy="11" r="9" fill="var(--pink)" strokeWidth="5" />
        {/* feet */}
        <ellipse cx="74" cy="205" rx="16" ry="9" fill="var(--ink)" strokeWidth="0" />
        <ellipse cx="126" cy="205" rx="16" ry="9" fill="var(--ink)" strokeWidth="0" />
        {/* body */}
        <path
          d="M36 122 C36 62 68 36 100 36 C132 36 164 62 164 122 C164 176 142 202 100 202 C58 202 36 176 36 122Z"
          fill="var(--yellow)"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* cheeks */}
        <ellipse cx="52" cy="150" rx="11" ry="7" fill="var(--pink)" strokeWidth="0" opacity="0.8" />
        <ellipse cx="148" cy="150" rx="11" ry="7" fill="var(--pink)" strokeWidth="0" opacity="0.8" />
        {/* glasses */}
        <path d="M98 112 L102 112" fill="none" strokeWidth="5" strokeLinecap="round" />
        <circle cx="74" cy="112" r="25" fill="#fff" strokeWidth="5" />
        <circle cx="126" cy="112" r="25" fill="#fff" strokeWidth="5" />
        {closed ? (
          <>
            <path d="M62 114 Q74 124 86 114" fill="none" strokeWidth="4" strokeLinecap="round" />
            <path d="M114 114 Q126 124 138 114" fill="none" strokeWidth="4" strokeLinecap="round" />
          </>
        ) : (
          <g className="mascot-pupils" style={{ transform: `translate(${pupil.x}px, ${pupil.y}px)` }}>
            <circle cx="74" cy="112" r="9" fill="var(--ink)" strokeWidth="0" />
            <circle cx="126" cy="112" r="9" fill="var(--ink)" strokeWidth="0" />
            <circle cx="71" cy="108" r="3" fill="#fff" strokeWidth="0" />
            <circle cx="123" cy="108" r="3" fill="#fff" strokeWidth="0" />
          </g>
        )}
        {/* mouth */}
        <g fill="none" strokeWidth="5" strokeLinecap="round">
          {mood === "wow" ? (
            <ellipse cx="100" cy="160" rx="9" ry="11" fill="var(--ink)" />
          ) : reading ? (
            <circle cx="100" cy="160" r="6" fill="var(--ink)" />
          ) : (
            mouths[mood] || mouths.happy
          )}
        </g>
        {/* hands: slide up over the eyes when hide is on */}
        <g className={`mascot-hands${hide ? " is-up" : ""}`}>
          <ellipse cx="74" cy="116" rx="29" ry="23" fill="var(--yellow)" strokeWidth="5" />
          <ellipse cx="126" cy="116" rx="29" ry="23" fill="var(--yellow)" strokeWidth="5" />
        </g>
      </g>
    </svg>
  );
}

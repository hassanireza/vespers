import type { ReactElement } from "react";

/**
 * The two Covenant marks as real vector glyphs, drawn on a 64 unit square.
 *
 *  X: two crossed blades with a small jewel where they meet.
 *  O: a seal: a heavy ring, a fine inner ring and a centre point.
 *
 * Both use currentColor, so the colour comes from CSS (--mark-x warm, --mark-o cool).
 * Strokes carry pathLength="1" and the class "mark-stroke" so they can be drawn on with a dash animation.
 */
export function XGlyph(): ReactElement {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path className="mark-stroke" pathLength="1" d="M17 17L47 47" strokeWidth="4.6" stroke="currentColor" />
      <path className="mark-stroke" pathLength="1" d="M47 17L17 47" strokeWidth="4.6" stroke="currentColor" />
      <path className="mark-fill" d="M32 26.5L37.5 32L32 37.5L26.5 32Z" fill="var(--color-bg)" stroke="currentColor" strokeWidth="1.6" />
    </g>
  );
}

export function OGlyph(): ReactElement {
  return (
    <g fill="none" strokeLinecap="round">
      <circle className="mark-stroke" pathLength="1" cx="32" cy="32" r="17" strokeWidth="4.6" stroke="currentColor" />
      <circle className="mark-fill" cx="32" cy="32" r="9" strokeWidth="1.4" stroke="currentColor" opacity="0.55" />
      <circle className="mark-fill" cx="32" cy="32" r="2.2" fill="currentColor" />
    </g>
  );
}

interface MarkProps {
  mark: "X" | "O";
  className?: string;
}

export function Mark({ mark, className = "" }: MarkProps): ReactElement {
  return (
    <svg viewBox="0 0 64 64" className={`mark mark-${mark.toLowerCase()} ${className}`.trim()} aria-hidden="true" focusable="false">
      {mark === "X" ? <XGlyph /> : <OGlyph />}
    </svg>
  );
}
